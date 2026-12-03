gimport QtQuick
import QtQuick.Controls
import GeneralBiz
import AigcService
import FusionUI
import MaterialPanel

import VECreator
LVWindow {
    id: root
    width: 860
    height: 702
    minimumWidth: 860
    minimumHeight: 702
    modality: Qt.ApplicationModal
    resizable: false
    movable: true
    showMaxBtn: false
    showMinBtn: false
    title: i18n.tr("pc_ai_effect_inspiration")
    closeOnCtrlW: false
    property var viewModel: null
    property var panelID;
    property var enterFrom;

    LVWindow.TitleBar {
        id: titleBar
    }

    onPanelIDChanged: {
        feedFlowCategory.panelID = root.panelID
    }

    MaterialPanel {
        id: feedPanel
        color: LVColor.Black1
        clip: false

        anchors {
            top:parent.top
            topMargin: 36
            left: parent.left
            right: parent.right
            bottom: parent.bottom
        }

        QUIShapeRectangle {
            anchors.fill: parent
            color:  LVColor.Black1
            rightBottomRadius: 8
            clip: true

            AigcCategoryView {
                id: feedFlowCategory
                anchors.fill: parent
                viewModel: root.viewModel
                panelID: root.panelID
                enterFrom: root.enterFrom
            }
        }
    }
}
