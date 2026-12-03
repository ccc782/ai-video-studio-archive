import QtQml.Models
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

    property var viewModel: DraftInspectorVideoAnimationViewModel{}

    Component.onCompleted: {
        viewModel.addSubViewModel(animationSettingView.videoAnimationViewModel)
    }

    useInternalFlickable: true

    embeddedControlBarView: {
        if (!visible || !animationSettingView.sliderVisible) {
            return null
        }
        
        return animationSettingView.controlBarContainer
    }

    AnimationSettingSubView {
        id: animationSettingView

        anchors.fill: parent
    }
}
