(import QtQuick
import FusionUI
import VECreator

Loader {
    id: root

    property bool deferCreation: LVSystemInfo.isAndroid && AppPerformanceGlobalConfig.deferUnvisitedMaterialPanelQmlCreationEnable
    property bool loadEnabled: true
    property bool loadWhen: visible
    readonly property bool hasBeenVisited: state.visited
    // 内容根节点的 visible 需绑定此值，保证延迟创建后触发首次 visibleChanged。
    readonly property bool contentVisible: !deferCreation || status === Loader.Ready

    active: loadEnabled && (!deferCreation || hasBeenVisited)

    QtObject {
        id: state
        property bool completed: false
        property bool visited: false
        property var pendingActions: []
    }

    function ensureLoaded() {
        if (loadEnabled) {
            state.visited = true
        }
        return item
    }

    function runWhenLoaded(action) {
        if (!loadEnabled || status === Loader.Error) {
            return
        }
        if (status === Loader.Ready && item) {
            action(item)
            return
        }
        state.pendingActions.push(action)
        ensureLoaded()
    }

    onLoaded: {
        let loadedItem = item
        let actions = state.pendingActions
        state.pendingActions = []
        for (let index = 0; index < actions.length; ++index) {
            if (!loadEnabled || item !== loadedItem) {
                break
            }
            actions[index](loadedItem)
        }
    }

    onStatusChanged: {
        if (status === Loader.Error) {
            state.pendingActions = []
        }
    }

    function visitIfNeeded() {
        if (state.completed && loadEnabled && loadWhen) {
            ensureLoaded()
        }
    }

    onLoadWhenChanged: visitIfNeeded()
    onLoadEnabledChanged: {
        if (!loadEnabled) {
            state.pendingActions = []
        }
        visitIfNeeded()
    }
    Component.onCompleted: {
        state.completed = true
        visitIfNeeded()
    }
}
