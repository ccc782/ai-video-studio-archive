
\import QtQml
import QtQuick
import QtQuick.Controls
import QtQuick.Window
import Qt5Compat.GraphicalEffects
import GeneralBiz
import FusionUI
import MaterialPanel

import VECreator
import GeneralBizUI


LVWindow {
    id: webRoot

    property bool loadCompleted : false
    property alias sourceUrl: webItem.sourceUrl
    property int sideMargin:  vePlatform.isOSX() ? 2 : 4
    property int bottomMargin: vePlatform.isOSX() ? 0 : 6
    property int webViewWidth: 960
    property int webViewHeight: 620
    property int webTitleHeight : 36
    minimumWidth : 960
    minimumHeight : 620
    property var webModel : null

    //flags: LVSystemInfo.isMac ? Qt.Tool : Qt.Window
    modality: Qt.NonModal
    movable: true
    resizable: true
    showMinBtn: false
    enableFixMacBackgroundColor: true
    interceptClose: true // 拦截关闭事件，触发attemptClose
    height: webViewHeight + titleBar.height
    width: webViewWidth

    LVWindow.TitleBar {
        id: titleBar
    }

    WebViewItem {
        id: webItem
        anchors.fill: parent
        anchors.topMargin: titleBar.height
        anchors.bottomMargin: sideMargin
        anchors.leftMargin: sideMargin
        anchors.rightMargin: sideMargin
        width: webRoot.width - 2 * sideMargin
        bkColor: LVColor.Black1
        x:sideMargin
        sourceUrl: ""

        LoadTipPanel {
            id: loadingImage
            loadingText: i18n.tr("loading")
            failLoadingText: i18n.tr("pc_failed_to_load")

            //visible: !webRoot.webModel.loadCompleted
            isLoading: !webRoot.webModel.loadCompleted
            onSignalRetry: {
                webItem.reload()
            }
        }
    }

    
    onAttemptClose: {
        if (webModel) {
            webModel.onDialogClosing()
        }
    }

    onWebModelChanged: {
        if (webModel) {
            webModel.initWebViewItem(webItem);
        }
    }

    onHeightChanged: {
        let availableHeight = Screen.desktopAvailableHeight
        console.log("[WebPersonalPageDialog.qml] avail height: " + availableHeight + ", width: " +webRoot.height)
        if (webRoot.height > availableHeight) {
            webRoot.webViewHeight = availableHeight - titleBar.height
        }
    }

    onWidthChanged: {
        let availableWidth = Screen.desktopAvailableWidth
        console.log("[WebPersonalPageDialog.qml] avail width: " + availableWidth + ", width: " +webRoot.width)
        if (webRoot.width > availableWidth) {
           webRoot.webViewHeight = availableWidth
        }
    }
}
