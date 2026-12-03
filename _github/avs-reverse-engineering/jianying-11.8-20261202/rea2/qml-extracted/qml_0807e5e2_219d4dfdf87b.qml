timport QtQml
import QtQuick
import QtQuick.Controls
import QtQuick.Window
import Qt5Compat.GraphicalEffects
import GeneralBiz
import FusionUI
import MaterialPanel

import VECreator
import GeneralBizUI
LVModalDialog {
    id: root

    property bool loadCompleted : false
    property alias sourceUrl: webItem.sourceUrl
    property int sideMargin:  vePlatform.isOSX() ? 2 : 4
    property int bottomMargin: vePlatform.isOSX() ? 0 : 6
    property int webViewWidth: 376
    property int webViewHeight: 396
    property var webModel : null

    showCloseBtn: false
    showMaxBtn: false
    showMinBtn: false
    enableFixMacBackgroundColor: true
    interceptClose: true // 拦截关闭事件，触发attemptClose
    height: webViewHeight + titleBar.height
    width: webViewWidth

    deleteOnClose: true
    title: viewModel.title
    visible: false

    LVModalDialog.TitleBar {
        id: titleBar
    }

    WebViewItem {
        id: webItem
        anchors.fill: parent
        anchors.topMargin: titleBar.height
        anchors.bottomMargin: sideMargin
        anchors.leftMargin: sideMargin
        anchors.rightMargin: sideMargin
        width: root.width - 2 * sideMargin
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
}
