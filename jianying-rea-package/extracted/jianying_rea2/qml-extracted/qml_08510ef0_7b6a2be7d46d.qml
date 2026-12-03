<import QtQuick
import FusionUI
import MaterialPanel
import GeneralBizUI

import VECreator

QUIShapeRectangle {
    id: root
    visible:false
    radius: 8
    anchors.fill: parent
    color: LVColor.White0A
    borderWidth: 1
    borderColor: LVColor.Alpha10W_White_01
    borderStyle: Qt.DashLine
    dashPattern: [1,3]
    property DefaultFavousItemViewModel viewModel: null

    Text {
        id: title
        text: viewModel?viewModel.detailTitleInfo:i18n.tr("no_favorites_yet")
        color: LVColor.Text_Primary
        font: LVFont.SubtitleRegular12
        anchors {
            top: root.top
            topMargin: 27
            horizontalCenter: root.horizontalCenter
        }
    }

    Text {
        id: detail
        text: viewModel?viewModel.detailTipInfo:i18n.tr("pc_favorite_music_will_appear_here")
        color: LVColor.Text_Tertiary
        font: LVFont.ButtonRegular11
        anchors {
            top: title.bottom
            topMargin: 4
            horizontalCenter: root.horizontalCenter
        }
    }
}
