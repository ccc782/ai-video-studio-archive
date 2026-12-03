import QtQuick
import QtQuick.Controls
import GeneralBiz
import MaterialPanel
import GeneralBizUI

import VECreator

import FusionUI

OnlineResourceInfoView {
    id:root
    property OnlineCompositionInfoViewModel viewModel : null
    baseViewModel: viewModel
    width: 120
    height: 80
    isOpenContentBG: true
    Text {
        id: durationLabel
        text: viewModel ? viewModel.durationStr : ""
        color: LVColor.White00
        font: LVFont.OverlineRegular10
        visible: viewModel ? viewModel.showDurationLabel: false
        anchors {
            right: parent.right
            rightMargin: 4
            top: parent.top
            topMargin: 4
        }

        layer.enabled: true

        horizontalAlignment: Text.AlignHCenter

        onTextChanged: {
            let rc = LVFont.getTextRect(durationLabel.font, durationLabel.text)
            durationLabel.width = rc.width + 2
        }
    }
    onViewModelChanged: {
        if (viewModel) viewModel.qmlInit()
    }
}
