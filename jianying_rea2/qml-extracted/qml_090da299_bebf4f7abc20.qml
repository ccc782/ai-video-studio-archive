
import QtQml
import QtQuick
import QtQuick.Controls
import QtQuick.Window
import QtQuick.Layouts
import GeneralBiz
import FusionUI

import VECreator
import WebReview
Item {
	id: root

    property CCReviewTeamMemberViewModel viewModel: CCReviewTeamMemberViewModel{}
    property int memberSize: viewModel ? viewModel.memberSize : 0
    property string pageFrom: ""

    RowLayout {
        anchors.fill: parent
        spacing: 0
        VETextWithTip {
            Layout.fillWidth: true
            Layout.fillHeight: true
            elide: Text.ElideRight
            text: i18n.tr("pc_sharereview_member_share")
            font: LVFont.ButtonRegular11
            color: LVColor.Text_Primary
            verticalAlignment: Qt.AlignVCenter
        }

        Item {
            Layout.preferredWidth: avatarList.width + btn.width
            Layout.fillHeight: true
            Layout.leftMargin: 4

            ListView {
                id: avatarList
                property int selectedSize: viewModel.selectedMemberModel.memberSize
                width: selectedSize * 16 - (selectedSize - 1) * 4
                height: parent.height
                interactive: false
                orientation: ListView.Horizontal
                spacing: -4
                model: viewModel.selectedMemberModel
                visible: selectedSize > 0
                delegate: Rectangle {
                    id: avatarItem
                    property string cover: model.cover
                    width: 16
                    height: 16
                    radius: 8
                    border.width: 1
                    border.color: "#999999"
                    color: LVColor.Black0
                    EMRoundedImage {
                        anchors.fill: parent
                        color: LVColor.Clear
                        radius: 8
                        contentImage: Image {
                            source: avatarItem.cover
                        }
                    }
                }
            }

            Image {
                id: btn
                anchors.right: parent.right
                width: 20
                height: 20
                sourceSize: Qt.size(20 * 2, 20 * 2)
                source: "qrc:/WebReview/resources/morebtn.svg"
            }
        }

        MouseArea {
            anchors.fill: parent
            hoverEnabled: true
            cursorShape: containsMouse ? Qt.PointingHandCursor : Qt.ArrowCursor
            onClicked: {
                viewModel.openMemberSelectDialog(root.pageFrom)
            }
        }
    }
}
