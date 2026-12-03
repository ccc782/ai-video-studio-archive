import QtQml.Models
import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import GeneralBiz
import FunctionPanel

import VECreator
import Purchase
import FusionUI
PanelSettingCommonViewContentColumn {
    id: root

    property var viewModel: DraftInspectorAudioSpeedViewModel{}

    embeddedControlBarView: soundSpeedSubView.controlBarContainer

    SoundSpeedChangeSettingSubView {
        id: soundSpeedSubView

        baseViewModel: viewModel.handler()

        anchors.fill: parent
    }
}
