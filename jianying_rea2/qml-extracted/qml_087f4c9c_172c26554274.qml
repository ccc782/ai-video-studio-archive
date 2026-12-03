import QtQuick
import GeneralBiz
import MaterialPanel
import GeneralBizUI

import VECreator

import FusionUI
ResourceInfoView {
    id: root

    radius: 8

    property AdjustInfoViewModel viewModel: null
    baseViewModel: viewModel

    contentView: Item {
        anchors.fill: parent

        Rectangle {
            id: mask
            color: LVColor.Black0
            anchors.fill: parent
            radius: root.radius
            visible: false
            antialiasing: true
            smooth: true
        }

        Text {
            id: titleLabel
            text: i18n.tr("pc_default_adjust")
            color: LVColor.Text_Primary
            font: LVFont.ButtonRegular11
            wrapMode: Text.Wrap
            elide: Text.ElideRight
            verticalAlignment: Text.AlignVCenter
            horizontalAlignment: Text.AlignHCenter
            anchors.fill: parent
        }
    }
    onViewModelChanged: {
        if (viewModel) viewModel.qmlInit()
    }
}
