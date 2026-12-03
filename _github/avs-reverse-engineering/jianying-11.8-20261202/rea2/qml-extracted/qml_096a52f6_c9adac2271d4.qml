kimport QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import QtQuick.Window
import GeneralBiz
import Export
import FusionUI
import HomeScene
import SceneManager

import VECreator
import GeneralBizUI
import MaterialPanel
LVWindow {

    property var sourceUrl: ""
    property var jsbModel: null

    id: webRoot
    title: ""
    deleteOnClose: false
    showCloseBtn: true
    showMinBtn: false
    movable: false
    modality: Qt.WindowModal

    LVWindow.TitleBar {
        id: titleBar
    }

    WebViewItem {
        anchors.fill: parent
        anchors.topMargin: titleBar.height
        id: webItem
        bkColor: LVColor.Black1
        sourceUrl: webRoot.sourceUrl
        width: parent.width
        x: sideMargin

        LoadTipPanel {
            id: loadingImage
            failLoadingText: i18n.tr("loading_unsuccessful_n")
            isLoading: WebViewItem.Loading === webItem.loadingState
            loadingText: i18n.tr("loading")
            visible: WebViewItem.LoadEnd !== webItem.loadingState && webRoot.publisher.loadCompleted

            onSignalRetry: {
                webItem.reload();
            }
        }
    }

    onJsbModelChanged: {
        if (jsbModel) {
            jsbModel.setWebViewItem(webItem);
        }
    }

    onClosing: {
        webItem.realClosed();
    }
}
