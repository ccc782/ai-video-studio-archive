"import QtQuick
import VECreator

Item {
    id: root
    // 外部接口
    property Flickable viewport
    property Component sourceComponent
    property bool allowActivate: true

    // 占位，预测高度
    property real estimateHeight: 22
    // 外部显式折叠（可选）
    property bool externalCollapsed: !allowActivate

    // 稳定性
    property bool keepViewportStable: true
    property int  measureDebounceMs: 32
    property bool viewportReady: viewport && viewport.width > 0 && viewport.height > 0 && parent && parent.height > 0

    property alias item: loader.item
    property alias loaderAsynchronous: loader.asynchronous

    property bool inViewport: false
    property bool everLoaded: false
    property real measuredHeight: estimateHeight
    property real targetHeight: externalCollapsed ? 0 : (everLoaded ? measuredHeight : estimateHeight)

    height: targetHeight
    width: parent.width
    clip: true

    Behavior on height  {
        PropertyAnimation {
            duration: 100
            easing.type: Easing.OutQuart
        }
    }

    // 主动加载接口
    function load() {
        if (allowActivate) {
            loader.eagerLoad = true
        }
    }

    // 让这个LazyItem滚动到可视区域
    function scrollToViewport() {
        console.log("[DeepLink] viewport: ", viewport)
        if (!viewport) {
            console.warn("[DeepLink] viewport not found!")
            return
        }
        let pos = mapToItem(viewport.contentItem, 0, 0)
        let posY = pos.y
        console.log("[DeepLink] viewport.contentY: ", viewport.contentY, " posY: ", posY)
        viewport.contentY = posY
    }

    function scrollPosY(yHeight) {
        console.log("[DeepLink] flickableItem: ", viewport);
        if (!viewport) {
            console.warn("[DeepLink] flickableItem not found!");
            return
        }
        viewport.contentY += yHeight;
    }

    readonly property bool parentColumn: parent && parent instanceof Column
    readonly property int parentSpacing: (parent && parent.spacing !== undefined) ? parent.spacing : 0
    function calculateItemTopInContent() {
        let top = 0
        if (parentColumn) {
            for (let i = 0; i < parent.children.length; i++) {
                let child = parent.children[i]
                if (child === root) {
                    break
                }

                let childHeight = child.height
                if(child instanceof PanelSettingsLazyItem) { ///< PanelSettingsLazyItem有动画控制，height不会立刻变化，改用targetHeight
                    childHeight = child.targetHeight
                }

                if (child.visible && childHeight > 0) {
                    top += childHeight
                    top += parentSpacing
                }
            }
            let parentTopInContent = parent && viewport ? parent.mapToItem(viewport.contentItem, 0, 0).y : 0
            top += parentTopInContent
        } else {
            top = root.mapToItem(viewport.contentItem, 0, 0).y
        }
        return top
    }

    // 处理视口状态
    onViewportReadyChanged: { Qt.callLater(updateInViewportState) }
    onAllowActivateChanged: { Qt.callLater(updateInViewportState) }
    Component.onCompleted: { Qt.callLater(updateInViewportState) }
    Connections {
        target: viewport
        function onContentYChanged() { updateInViewportState() }
        function onHeightChanged() { updateInViewportState() }
        function onContentHeightChanged() { updateInViewportState() }
    }

    function updateInViewportState() {
        if (everLoaded) {
            // 已加载不再计算
            return
        }
        let inViewportState = false
        do {
            if (!viewportReady || !allowActivate) {
                break
            }
            let itemTopInContent = calculateItemTopInContent()
            let itemBottomInContent = itemTopInContent + height
            if (itemBottomInContent <= viewport.contentY) {
                break
            }
            inViewportState = itemTopInContent < (viewport.contentY + viewport.height)
        } while (false)
        inViewport = inViewportState
    }

    Loader {
        id: loader
        property bool eagerLoad: false
        property bool canActive: root.allowActivate && (inViewport || loader.eagerLoad)
        width: root.width
        active: false
        sourceComponent: root.sourceComponent

        function evalActive() {
            if(AppPerformanceGlobalConfig.functionPanelOptimizeEnable) {
                if(!active) {
                    active = canActive
                }
            } else {
                active = true
            }
        }
        onCanActiveChanged: { evalActive() }
        Component.onCompleted: { evalActive() }
        onLoaded: { everLoaded = true; measureDebounce.restart(); }
        onImplicitHeightChanged: { measureDebounce.restart() }
    }

    // 防抖
    Timer {
        id: measureDebounce
        interval: measureDebounceMs
        repeat: false
        onTriggered: () => { applyMeasuredHeight() }
    }

    function applyMeasuredHeight() {
        let h = 0
        if (!loader.item) {
            h = estimateHeight
        } else if (root.externalCollapsed) {
            h = 0
        } else {
            h = loader.item.height
        }
        if (Math.abs(h - root.measuredHeight) >= 0.5) {
            root.measuredHeight = h
        }
    }
}
