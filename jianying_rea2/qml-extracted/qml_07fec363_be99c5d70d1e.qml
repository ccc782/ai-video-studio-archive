
uimport QtQml
import QtQuick
import QtQuick.Controls
import QtQuick.Window
import Qt5Compat.GraphicalEffects
import GeneralBiz
import FusionUI
import MaterialPanel

import VECreator
import GeneralBizUI
import CustomisePopup
LVModalDialog {
    id: root

    property LynxPopupWindowViewModel viewModel: LynxPopupWindowViewModel{}
    property alias sourceUrl: webItem.sourceUrl
    property var webviewMargin: 0
   
    showCloseBtn: true
    deleteOnClose: false 
    enableFixMacBackgroundColor: true
    fixedHeight: viewModel.height
    fixedWidth: viewModel.width
    modality: viewModel.isModal ?  Qt.ApplicationModal : Qt.NonModal
    movable: true
    resizable: false
    visible: false
    title: viewModel.title === "" ? webItem.title : viewModel.title

    interceptClose: true
    onAttemptClose: {
        viewModel.requestClose()  
    }

    Connections {
        target: viewModel

        function onSigCloseWindow() {
            root.realClose()
        }
    }

    function updateTitleWidth() {
        if (titleBar.titleText) {
            // 实际的宽度计算逻辑
            var edgeWidth = root.titleBarRightEdge || 0
            titleBar.titleText.width = Math.min(titleBar.titleText.implicitWidth, 
                                     width - edgeWidth - (LVSystemInfo.isWin ? 16 : edgeWidth))
        }
    }

    LVWindow.TitleBar {
        id: titleBar
        maximumLineCount: 1

        Component.onCompleted: {
            // 确保在titleBar完成初始化后再处理宽度变化
            Qt.callLater(function() {
                root.onTitleBarRightEdgeChanged.connect(updateTitleWidth)
                updateTitleWidth()
            })
        }
    }
    LynxWebViewItem {
        id: webItem
        function onRealClosed() {
            webItem.realClosed();
        }

        anchors.fill: parent
        anchors.leftMargin: webviewMargin
        anchors.rightMargin: webviewMargin
        anchors.bottomMargin: webviewMargin
        anchors.topMargin: titleBar.height
        sourceUrl: viewModel.channel

        Component.onCompleted: {
            viewModel.setLynxItem(webItem);
            root.closing.connect(onRealClosed);
        }

        LoadTipPanel {
            id: loadingImage
            failLoadingText: i18n.tr("pc_failed_to_load")
            isLoading: WebViewItem.Loading === webItem.loadingState
            loadingText: i18n.tr("loading")
            visible: WebViewItem.LoadEnd !== webItem.loadingState

            onSignalRetry: {
                webItem.reload();
            }
        }
    }
}
