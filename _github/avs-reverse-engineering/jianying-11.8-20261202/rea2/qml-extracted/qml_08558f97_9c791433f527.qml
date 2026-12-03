wimport QtQuick
import GeneralBiz
import FusionUI
import MaterialPanel

import VECreator
TabPanel {
    id: root
    viewmodel: MainTabPanelViewModel{}
    property int layoutMode
    property bool enterTextEditor: false

    Component.onCompleted: {
        OOBEWindowViewModel.addHighlightItem(OOBEWindowViewModel.SCENE_SWITCH_TO_EFFECT_TAB, this);
        OOBEWindowViewModel.setGuideItem(OOBEWindowViewModel.GUIDE_ITEM_EFFECT_TAB_PANEL, this);
        
        viewmodel.leftTabWidth = root.leftTabWidth
        viewmodel.tabBarHeight = root.tabBarHeight
    }

    onLeftTabWidthChanged: {
        viewmodel.leftTabWidth = root.leftTabWidth
    }
    
    onTabBarHeightChanged: {
        viewmodel.tabBarHeight = root.tabBarHeight
    }
    
    Shortcut {
        autoRepeat: false
        sequences: VEShortcut.switchTab
        enabled: root.visible && (root.viewmodel.index >= 0 && root.count > 0) && root.viewmodel.enableSwitchKey
        onActivated: {
            viewmodel.context.didAction(MainTabEnum.TabSelected, "shortkey")
            root.viewmodel.index = (root.viewmodel.index+1)%root.count // index+1
            viewmodel.context.popAction(MainTabEnum.TabSelected);
        }
    }

    Shortcut {
        id:importShortcut
        autoRepeat: false
        sequences: VEShortcut.importMedia
        enabled: root.visible && !VEMask.maskVisible && !OOBEWindowViewModel.OOBEEnabled
        onActivated: {
            root.viewmodel.shortcutImport("shortkey")
        }
    }

    // DockWidget 的拖拽区域
    MouseArea {
        id: dragMouseArea
        objectName: "mousearea"
        anchors {left: parent.left; top: parent.top;}
        width: parent.width
        height: root.tabBarHeight
        property bool hasPressAndhold: false
        enabled: {
            if(EditorLayoutMgr.layoutUpgradeEnable) {
                return !enterTextEditor;
            }

            return layoutMode == 0 || layoutMode == 1 || layoutMode == 5
        }

        pressAndHoldInterval: 300
        hoverEnabled: true
        property bool isHover: false
        property bool showHoverCusor: enabled && isHover && !hasPressAndhold
        onEntered: isHover = true
        onExited: isHover = false
        z: -1

        onShowHoverCusorChanged: {
            if (showHoverCusor)
                // 设置鼠标图标为特殊图片
                appContext.setCursor(this, ":/VECreator/resources/windows/ArrWindows.svg")
            else if (hasPressAndhold)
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
}
