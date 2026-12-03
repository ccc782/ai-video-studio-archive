Qimport QtQuick
import QtQuick.Layouts
import Qt5Compat.GraphicalEffects
import Export
import FusionUI
import VECreator

Item {
    property WebReviewShareToTeamDialogMemberItemViewModel viewModel: null
    Image {
        id: list_item_img
        width: 22
        height: 22
        anchors.left: parent.left
        anchors.verticalCenter: parent.verticalCenter
        source: viewModel?.avatar ?? ""
        layer.enabled: true
        layer.effect: OpacityMask {
            maskSource: Item {
                width: list_item_img.width
                height: list_item_img.height
                Rectangle {
                    anchors.fill: parent
                    radius: 11
                }
            }
        }
    }

    Text {
        font: LVFont.ButtonSemibold11
        color: LVColor.Text_Primary
        text: viewModel?.userName ?? ""
        anchors.left: list_item_img.right
        anchors.leftMargin: 6
        anchors.verticalCenter: parent.verticalCenter
    }

    LVCheckBox {
        anchors.verticalCenter: parent.verticalCenter
        anchors.right: parent.right
        animated: false
        checked: viewModel?.selected ?? false
        onCheckedChanged: {
            if (viewModel) {
                viewModel.setSelectState(checked)
            }
        }
    }
}
