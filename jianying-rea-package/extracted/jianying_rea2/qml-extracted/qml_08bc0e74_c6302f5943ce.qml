		import QtQuick
import QtQuick.Controls
import FusionUI
import VECreator
import FunctionPanel

Item {
    id: root

    anchors.fill: parent

    property InspectorContainerViewModel viewModel: null

    property int layoutMode
    property bool enterTextEditor: false

    property alias titleBarMouseArea : dragMouseArea
    
    Item {
        id: titleItem
        height: 42
        clip: true
        
        anchors {
            top: parent.top
            left: parent.left
            right: parent.right
        }
    }

    Rectangle {
        id: separateLine
        antialiasing: true
        color: LVColor.Black0
        height: 0.5
        z:1

        anchors {
            left: parent.left
            right: parent.right
            bottom: titleItem.bottom
        }
    }

    // DockWidget 的拖拽区域
    MouseArea {
        id: dragMouseArea
        anchors.fill: titleItem
        enabled: {
            if(EditorLayoutMgr.layoutUpgradeEnable) {
                return !enterTextEditor;
            }

            return layoutMode == 0 || layoutMode == 3 || layoutMode == 5
        }
        property bool hasPressAndhold: false
        pressAndHoldInterval: 300
        hoverEnabled: true
        property bool isHover: false
        property bool showHoverCusor: enabled && isHover && !hasPressAndhold
        onEntered: isHover = true
        onExited: isHover = false

        onShowHoverCusorChanged: {
            if (showHoverCusor)
                // 设置鼠标图标为特殊图片
                appContext.setCursor(this, ":/VECreator/resources/windows/ArrWindows.svg")
            else if (enabled && hasPressAndhold)
                cursorShape = Qt.ClosedHandCursor
            else
                cursorShape = Qt.ArrowCursor
        }

        onPressAndHold: {
            hasPressAndhold = true;
        }
        onReleased: {
            hasPressAndhold = false
        }

        function setHasPressAndhold(v) {
            hasPressAndhold = v
        }
    }

    onViewModelChanged: {
        if (root.viewModel) {
            root.viewModel.beginInit()
            root.viewModel.setContainerView(root)
            root.viewModel.endInit()
        }
    }
}
