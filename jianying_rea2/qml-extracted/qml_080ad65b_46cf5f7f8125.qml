fimport QtQuick
import QtQuick.Controls
import GeneralBiz
import MaterialPanel
import Feedback
import GeneralBizUI

Rectangle{
    id: control
    color: "transparent"

    function showWebView(show){
        webItem.showBrowserWidget(show);
    }

    function onRealClosed(){
        webItem.realClosed()
    }

    function loadingStatus(){
        return webItem.loadingState
    }

    property FeedbackImViewModel viewModel : FeedbackImViewModel{
        url : MessageListViewModel.imEntranceUrl
    }

    function webView() {
        return webItem;
    }

    signal signalClose()

    WebViewItem {
        id: webItem
        anchors.fill: parent
        bkColor:"#FFFFFF"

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

        Component.onCompleted: {
            if (viewModel) {
                viewModel.setWebViewItem(webItem);
            }
        }
    }

    Connections {
        target: webItem
        function onSigLoadEnd(http_status_code) {
            if (viewModel) {
                viewModel.logHttpRetCode(http_status_code)
            }
        }
    }

    Connections {
        target: MessageListViewModel
        function onImEntranceUrlChanged() {
            webItem.sourceUrl = viewModel.url
        }
    }

    Connections {
        target: viewModel
        function onSignalCloseIMFeedbackWindow() {
            control.signalClose();
        }

        function onCloseWebWindow() {
            control.signalClose();
        }
    }
}
