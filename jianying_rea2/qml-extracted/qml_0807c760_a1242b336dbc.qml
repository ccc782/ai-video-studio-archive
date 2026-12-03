import QtQuick
import QtQuick.Controls
import GeneralBiz
import MaterialPanel
import GeneralBizUI

import VECreator
import PersonalPage

import FusionUI
OnlineResourceInfoView {
    id: root
    property OnlineBaseMapInfoViewModel viewModel: null
    property real borderWidth: 1.5
    property color borderColor: LVColor.Brand_Primary_Default
    baseViewModel: viewModel
    importBtnVisible: false
    favbtnVisible: false
    width: 86
    height: 86
    useStaticCover: true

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
}
