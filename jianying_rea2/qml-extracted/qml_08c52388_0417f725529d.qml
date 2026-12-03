Bimport QtQml.Models
import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import GeneralBiz
import FunctionPanel

import VECreator
import Purchase
import FusionUI
PanelSettingCommonViewContentItem {
    id: root

    property var viewModel: DraftInspectorTextAnimationViewModel{}

    property bool isTextTemplate: false
    
    AnimationSettingView {
        id: animationSettingView

        anchors.fill: parent
    }
    
    Component.onCompleted: {
        animationSettingView.baseViewModel = viewModel.handler(isTextTemplate)
    }
}
