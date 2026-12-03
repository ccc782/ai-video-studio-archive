qimport QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import GeneralBiz
import FusionUI

import HomeScene
import VECreator
import MaterialPanel 
import GeneralBizUI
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
    closeOnCtrlW: false
    // property var viewModel: null
    // property var panelID;
    // property var enterFrom;

    // LVWindow.TitleBar {
    //     id: titleBar
    // }

    HomePageCCShareRecordPanel {
        id: feedPanel
        visible: true

        anchors {
            top:parent.top
            // topMargin: 36
            left: parent.left
            right: parent.right
            bottom: parent.bottom
        }
    }
}
