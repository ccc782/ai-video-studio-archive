%import QtQuick
import QtQuick.Controls
import GeneralBiz
import FusionUI
import MaterialPanel

import VECreator
import account_service
import GeneralBizUI

ResourceInfoView {
    id: root
    property TCLocalFlowerInfoViewModel viewModel: null
    baseViewModel: viewModel
    property bool selected: baseViewModel ? baseViewModel.selected : false
    color: LVColor.Black0
    width: 86
    height: 86
    radius: 8
    contentView: Item {
        anchors.fill: parent
        antialiasing: true
        Image {
            id: vectorCover
            anchors.fill: parent
            source: viewModel ? viewModel.image : ""
            sourceSize: Qt.size(width * 2, height * 2)
            smooth:true
            mipmap: true
            antialiasing: true
        }

        MouseArea{
            anchors.fill: parent
            enabled: baseViewModel.localFlower
            acceptedButtons: Qt.RightButton
            onClicked: {
                rightMenu.popup()
            }
        }

        LVMenu {
            id: rightMenu
            
            Action {
                text: i18n.tr("pc_delete")
                onTriggered: {
                    baseViewModel.deleteResource()
                }
            }
        }
    }
}






