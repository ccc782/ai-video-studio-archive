import QtQuick
import QtQuick.Controls
import QtQuick.Shapes
import QtQuick.Window
import Cover
import FusionUI

import VECreator

LVModalDialog {
    id: root

    property EditorBaseViewModel viewModel: null
    color: LVColor.Black1_BG_Level3
    deleteOnClose: false
    fixedHeight: viewModel.contentItemHeight + titleBar.height
    fixedWidth: viewModel.contentItemWidth
    title: viewModel.title
    visible: false

    onClosing: {
        if (viewModel != null) {
            if ( viewModel.isWebViewSelectedMode === true){
                viewModel.webViewCancle()
            }else{
                viewModel.close();
            }
        }
    }

    LVModalDialog.TitleBar {
        id: titleBar
    }
    Item {
        id: subViewContainer
        Component.onCompleted: {
            if (viewModel) {
                viewModel.setContainerItem(subViewContainer);
            }
        }

        anchors {
            fill: parent
            topMargin: titleBar.height
        }
    }
}
