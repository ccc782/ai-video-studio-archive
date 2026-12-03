|import QtQuick
import QtQuick.Controls
import GeneralBiz
import Cover
import MaterialPanel
import GeneralBizUI

import VECreator

import FusionUI


ResourceInfoView {
    id: root
    radius: 8
    property CoverDefaultTextInfoViewModel viewModel: null
    baseViewModel: viewModel
    importBtnVisible: false
    property real borderWidth: 1.5
    property color borderColor: LVColor.Brand_Primary_Default
    width: (viewModel?.miniWidthEnabled ?? false) ? 75 : 86
    height: (viewModel?.miniWidthEnabled ?? false) ? 75 : 86

    contentView: Item {
        anchors.fill: parent

        Text {
            id: titleLabel
            text: i18n.tr("default_text")
            font: LVFont.SubtitleRegular12
            color: 'white'
            wrapMode: Text.Wrap
            elide: Text.ElideRight
            verticalAlignment: Text.AlignVCenter
            horizontalAlignment: Text.AlignHCenter
            anchors.fill: parent
            anchors.margins: 4
        }
    }

    Rectangle {
        id: borderRectangle
        anchors.fill: parent
        border {
            width: root.borderWidth
            color: root.borderColor
        }
        radius: 8
        color: LVColor.Clear
        visible: viewModel ? viewModel.selected : false
    }
    
    onViewModelChanged: {
        if (viewModel) viewModel.qmlInit()
    }
}
