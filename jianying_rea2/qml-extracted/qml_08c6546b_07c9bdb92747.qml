simport QtQml.Models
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

    property var viewModel: DraftInspectorAudioLyricsAdaptedViewModel{}

    embeddedControlBarView: lyricsAdaptationSubView.controlBarContainer

    LyricsAdaptationSettingSubView {
        id: lyricsAdaptationSubView

        baseViewModel: viewModel.handler()

        anchors.fill: parent
        anchors.margins: 12
        containerHeight: root.containerHeight
    }
}
