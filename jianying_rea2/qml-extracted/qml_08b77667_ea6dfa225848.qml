Fimport QtQml.Models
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

    property var viewModel: DraftInspectorVideoSpeedViewModel{}

    Component.onCompleted: {
        viewModel.addSubViewModel(speedSettingView.linearSpeedSettingViewModel)
        viewModel.addSubViewModel(speedSettingView.curvedSpeedSettingViewModel)
        viewModel.addSubViewModel(speedSettingView.videoVelocitySpeedSettingViewModel)
    }

    useInternalFlickable: true

    embeddedControlBarView: {
        if (!visible || !speedSettingView.controlBarVisible) {
            return null
        }
        
        return speedSettingView.controlBarContainer
    }

    SpeedSettingSubView {
        id: speedSettingView

        anchors.fill: parent
        
        onCurrentIndexChanged: {
            viewModel.setIsCurveSpeedActivated(speedSettingView.currentIndex == 1, true)
        }
    }

    Connections {
        target: viewModel
        function onShowSpeedShortCutTriggered(curve_speed) {
            console.log("onShowSpeedShortCutTriggered, curve_speed:", curve_speed)
            speedSettingView.currentIndex = (curve_speed ? 1 : 0)
        }
    }
}
