import QtQuick
import GeneralBiz
import FusionUI
import Material
import VECreator

QUIShapeRectangle {
    id: root
    property VETabEffectGridModel viewModel: null
    color: LVColor.Clear
    anchors.fill: parent

    Text {
        id: title
        text: viewModel ? (viewModel.realTitle === "" ? viewModel.title : viewModel.realTitle) : ""
        color: LVColor.Grey1
        font: LVFont.OverlineRegular10
        width: parent.width
        elide: Text.ElideMiddle
        anchors {
            left: parent ? parent.left : undefined
            top: parent ? parent.top : undefined
            topMargin: viewModel ? viewModel.titleTopMargin : undefined
        }
        visible: viewModel ? viewModel.titleVisible : false
    }
}
