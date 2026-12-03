Limport QtQml.Models
import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import Qt5Compat.GraphicalEffects
import GeneralBiz
import FusionUI
import GeneralBizUI

import VECreator
import PersonalPage

ResourceInfoView {
    id: root
    property ExampleBaseMapSelfDefineInfoViewModel viewModel: null
    baseViewModel: viewModel
    importBtnVisible: false
    selectBorderVisible: false
    width: 86
    height: 86
    contentView: Item {
        id: borderRectangle
        anchors.fill: parent
        QUIShapeRectangle {
            anchors.fill: parent
            color: LVColor.White0A
            radius: 8
            borderWidth: 1
            borderColor: LVColor.White1A
            borderStyle: Qt.DashLine
            dashPattern: [2,2]
        }
        Image{
            id:add_selfdefine
            anchors.centerIn: parent
            width: 31
            height: 31
            sourceSize: Qt.size(width, height)
            source: "qrc:/GeneralBiz/personal_page/Resources/example_image_add_self_define.svg"
        }
    }
}
