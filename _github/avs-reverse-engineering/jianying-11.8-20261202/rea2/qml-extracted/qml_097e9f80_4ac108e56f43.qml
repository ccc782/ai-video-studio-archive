Eimport QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import GeneralBiz
import FusionUI
import HomeScene
import MaterialPanel
import Purchase

import VECreator
import GeneralBizUI
LVWindow {
    id: root
    property var viewModel: null
    property bool frameless: true
    deleteOnClose: true
    showMaxBtn: false
    showMinBtn: false
    showCloseBtn: !frameless || loadingImage.visible
    width: viewModel ? viewModel.winWidth : 540
    height: viewModel? viewModel.winHeight : 607
    enableFixMacBackgroundColor: true
    resizable: false
    modality: Qt.ApplicationModal
    color: LVColor.Black3

    Item {
        anchors.fill: parent
        anchors.topMargin: titleBar.height

        WebRouterItem {
            anchors.fill: parent
            lynxInitData: viewModel ? viewModel.lynxInitData : {}
            lynxKey: viewModel ? viewModel.lynxKey : ""
            onSigEventReceived: function(event_name, event_data) {
                if(viewModel){
                    viewModel.onSigEventReceived(event_name, event_data)
                }
            }
            onSigCommonEventReceived: function(jsb_name, param) {
                viewModel?.onSigCommonEventReceived(jsb_name, param)
            }
            onSigWindowSizeChanged: function(width, height) {
                viewModel?.onSigWindowSizeChanged(width, height)
            }
            onSigCloseWebView: function() {
                viewModel?.onSigCloseWebView()
            }
            onSigNewTitleReceived: function(title) {
                viewModel?.onSigNewTitleReceived(title)
            }
        }
        
        LoadTipPanel {
            id: loadingImage
            failLoadingText: i18n.tr("pc_failed_to_load")
            isLoading: viewModel ? WebViewItem.Loading === viewModel.loadState : false
            loadingText: i18n.tr("loading")
            visible: viewModel ? WebViewItem.LoadEnd !== viewModel.loadState : false

            onSignalRetry: {
                viewModel?.reloadWebView()
            }
        }
    }
}
