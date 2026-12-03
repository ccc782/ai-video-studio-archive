kimport QtQml.Models
import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import GeneralBiz
import FunctionPanel
import VECreator
import Purchase
import FusionUI

import GeneralBizUI
PanelSettingCommonViewContentItem {
    id: root

    property var viewModel: TCDraftInspectorTextAnimationViewModel{}
    
    Component {
        id: settingView

        TCAnimationSettingView {
            anchors.fill: parent
        }
    }

    Component {
        id: captionSettingView
        TCCaptionAnimationSettingView {
            anchors.fill: parent
        }
    }

    Loader {
        id: viewLoader
        anchors.fill: parent
        sourceComponent: viewModel.isCaption ? captionSettingView : settingView
    }
    
    Component.onCompleted: {
        viewLoader.item.baseViewModel = root.viewModel.handler()
    }
}
