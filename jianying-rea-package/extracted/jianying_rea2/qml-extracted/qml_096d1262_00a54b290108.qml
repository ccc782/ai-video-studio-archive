Timport QtQuick
import FusionUI
import QtQml
import QtQuick
import QtQuick.Controls
import QtQuick.Window
import Qt5Compat.GraphicalEffects
import GeneralBiz
import HomeScene
import Purchase

import VECreator
import account_service
import PopupWndMgr
import SceneManager
LVWindow {
    id: root
    
    property MainTitleSubscribePopWinViewModel viewModel: null
    property var anchorsItem: null

    property bool isFirstFocusOut: true
    deleteOnClose: false
    showMaxBtn: false
    showMinBtn: false
    showCloseBtn: false
    resizable: false
    //darkMaskOpacity: 0.1
    movable: false
    color: LVColor.Clear
    windowBorder.width: 0
    flags: LVSystemInfo.isMac ? (Qt.FramelessWindowHint | Qt.Tool) : Qt.FramelessWindowHint

    width: 303
    height: 383

    signal sigExited()

    // 失焦后自动隐藏
    onActiveFocusItemChanged: {
        console.log("activeFocusItem:" + activeFocusItem + ", isFirstFocusOut: " + root.isFirstFocusOut)
        if (!activeFocusItem) {
            if (root.isFirstFocusOut) {
                root.isFirstFocusOut = false;
                root.requestActivate()
                root.raise()
                return;
            }
            root.sigExited()
        }
    }
    Connections {
        target: appContext.mainWindow

        function onWidthChanged() {
            root.sigExited()
        }
        function onHeightChanged() {
            root.sigExited()
        }
    }
    Connections {
        function onEidtorPanelPressed() {
            root.sigExited()
        }

        target: VEMask
    }
    // 当鼠标焦点在别的窗口时，收起列表
    Connections {
        target: appContext

        function onFocusInOtherWindow(focusWindow) {
            console.log("onFocusInOtherWindow")
            if (focusWindow && focusWindow !== root) {
                root.sigExited()
            }
        }
    }

    function showWin(needShow) {
        if(anchorsItem === null) {
            console.log("anchorsItem null")
            return
        }
        let rootWindow = anchorsItem.Window.window
        if(rootWindow === null) {
            console.log("rootWindow null")
            return
        }
        let point = anchorsItem.mapToGlobal(0, 0)
        let itemx = point.x - rootWindow.x
        let itemy = point.y - rootWindow.y
        let itemwidth = anchorsItem.width
        let itemheight = anchorsItem.height

        webItem.width = root.width
        webItem.height = root.height

        let finalx = point.x - root.width / 2 + itemwidth / 2
        root.y = point.y + itemheight + 8
        let rightx = finalx + root.width

        if(rightx > Screen.width) {
            let diff = rightx - Screen.width
            finalx -= diff
        }

        root.x = finalx

        if(needShow){
            root.show()
            root.requestActivate()
            root.raise()
            webItem.notifyShow(true)
        }
        
    }

    function hideWin(){
        root.hide()
        webItem.notifyShow(false)
    }

    WebRouterItem {
        id: webItem
        lynxInitData: viewModel.initData()
        lynxQueryItems: viewModel.queryItems()
        lynxKey: viewModel.lynxKey()
        containerWindow: viewModel.containerWindow()

        function notifyShow(show){
            webItem.sendViewEvent("onVisibleChange", {"isVisible": show})
        }

        onSigEventReceived: function(event_name, event_data) {
            viewModel.onEventReceived(event_name, event_data)
        }
        onSigCommonEventReceived: function(jsb_name, param) {
            viewModel.onCommonEventReceived(jsb_name, param)
        }
        onSigWindowSizeChanged: function(width, height) {
            root.width = width
            root.height = height
            let isShow = root.visible
            showWin(isShow)
        }
        onSigCloseWebView: function() {
            root.sigExited()
        }
        onSigGlobalEventReceived: function(event_name, event_data){
            viewModel.onGlobalEventReceived(event_name, event_data)
        }

        Connections {
            target: viewModel
            function onSigSendEvent(event_name, event_data){
                webItem.sendViewEvent(event_name, event_data)
            }
        }
    }
}