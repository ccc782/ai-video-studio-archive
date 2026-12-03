Timport QtQuick
import QtQuick.Layouts
import Cover

import VECreator
import FusionUI
// tab 单个按钮
QUIShapeRectangle {
    id: root
    Layout.preferredHeight: 24
    Layout.preferredWidth: parent.width / 2
    Layout.alignment: Qt.AlignLeft
    color: viewModel.selected ? LVColor.Indigo0_Btn_Level2 : LVColor.Fill_Background_Level3
    leftTopRadius: viewModel.title === i18n.tr("template") ? 4 : 0
    rightTopRadius: viewModel.title === i18n.tr("pc_text")? 4 : 0
    rightBottomRadius: viewModel.title === i18n.tr("pc_text")? 4 : 0
    leftBottomRadius: viewModel.title === i18n.tr("template")? 4 : 0
    property MaterialTabViewModel viewModel: null
    property bool hovered: false
    property font textFont: viewModel !== null ? viewModel.titleFont : LVFont.ButtonRegular11

    Text {
        id: titleLabel
        text: viewModel !== null ? viewModel.title : ""   // ”模板“或”文字“
        color: viewModel
               !== null ? (viewModel.selected ? LVColor.Text_Primary : LVColor.Text_Secondary) : LVColor.Text_Tertiary
        font: root.textFont
        horizontalAlignment: Text.AlignHCenter
        verticalAlignment: Text.AlignVCenter
        anchors {
            fill: parent
            horizontalCenter: parent.horizontalCenter
            verticalCenter: parent.verticalCenter
        }
        Rectangle {
            id: vipIconSuperscript
            color: LVColor.Brand_Primary_Default
            height: 8
            radius: 4
            visible: viewModel.guideIconVisible
            width: 8

            anchors {
                right: parent.right
                top: parent.top
            }
        }
    }

    MouseArea {
        id: btnMouseArea
        anchors.fill: parent
        hoverEnabled: true
        onClicked: {
            if (viewModel === null) {
                return
            }
            viewModel.tabClicked()  // tab 按钮选中
        }
        onEntered: {
            root.hovered = true
        }
        onExited: {
            root.hovered = false
        }
    }
}
