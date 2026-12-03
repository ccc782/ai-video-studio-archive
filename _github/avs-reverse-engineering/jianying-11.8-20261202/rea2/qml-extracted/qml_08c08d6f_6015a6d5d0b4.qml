Fimport QtQuick
import QtQuick.Window
import QtQuick.Controls
import Qt5Compat.GraphicalEffects
import GeneralBiz
import FusionUI
import QtQuick.Layouts
import QtQml.Models
import VECreator
import FunctionPanel

import GeneralBizUI
Rectangle {
    id: root
    
    color: LVColor.Clear

    height: 22

    radius: 4

    width: {
        let W = 4 + stateItem.width + 4 + (Math.ceil(infoTextMetrics.boundingRect.width) + 4) + 4 + arrowIcon.width + 7
        if (root.maxWidth > 0 && W > root.maxWidth) {
            return root.maxWidth
        }
        return W;
    }

    property bool needShow: true

    property string scene: ""

    property real maxWidth: 300
    
    function showPanel() {
        panel.showFromItem(root, root.panelDirection, Qt.point(-4, 4))
    }

    visible: root.needShow && (viewModel.state === TaskCenterViewModel.Running ||
                               viewModel.state === TaskCenterViewModel.Failed)
    
    onVisibleChanged: {
        if (visible) {
            viewModel.entryDidShow()
        } else {
            panel.hide();
        }
    }

    property TaskCenterViewModel viewModel : TaskCenterViewModel {
        scene: root.scene 
    }
    // 面板展示方向
    property int panelDirection : TaskCenterPanel.Direction.Down

    Item {
        id: stateItem
        width: 16
        height: 16
        anchors {
            left: parent.left
            leftMargin: 4
            verticalCenter: parent.verticalCenter
        }

        Image {
            id: successIcon
            visible: viewModel.lastFinished
            anchors.fill: parent
            source: "qrc:/FunctionPanel/resources/task_success_filled.svg"
            sourceSize: Qt.size(width * 2, height * 2)
        }

        Image {
            id: runningIcon
            visible: viewModel.state === TaskCenterViewModel.Running && !viewModel.lastFinished
            source: "qrc:/FunctionPanel/resources/task_loading.svg"
            anchors.fill: parent
            sourceSize: Qt.size(width * 2, height * 2)
            smooth: true

            RotationAnimation on rotation {
                running: runningIcon.visible
                loops: Animation.Infinite
                from: 0
                to: 360
                duration: 2400
            }
        }

        Rectangle {
            id: failReddot
            width: 5
            height: 5
            anchors {
                top: parent.top
                topMargin: -1.5
                right: parent.right
                rightMargin: -1.5
            }
            visible: viewModel.failedCount > 0
            radius: 2.5
            color: LVColor.State_Negative_Default
            z: 1
        }
    }

    Text {
        id: infoText
        color: "#E6FFFFFF"
        font: LVFont.SubtitleSemibold12
        text: viewModel.infoText
        width: {
            let W = root.width - (4 + stateItem.width + 4 + 4 + arrowIcon.width + 7);
            return Math.min(implicitWidth, W);
        }
        height: parent.height
        verticalAlignment: Text.AlignVCenter
        elide: Text.ElideRight
        anchors {
            left: stateItem.right
            leftMargin: 4
        }
    }

    TextMetrics {
        id: infoTextMetrics
        font: infoText.font
        text: infoText.text
    }

    Image {
        id: arrowIcon
        source: "qrc:/FunctionPanel/resources/arrow_down.svg"
        width: 8
        height: 8
        sourceSize: Qt.size(width * 2, height * 2)
        mirrorVertically: panel.visible
        anchors {
            left: infoText.right
            leftMargin: 4
            verticalCenter: parent.verticalCenter
        }
    }

    MouseArea {
        anchors.fill: parent
        hoverEnabled: true
        acceptedButtons: Qt.LeftButton

        onEntered:{
            root.color = LVColor.Fill_Button_Level2
        }
        onExited:{
            root.color = LVColor.Clear
        }
        onPressed: {
            root.color = LVColor.Transparency_Black_010
        }
        onReleased: {
            root.color = LVColor.Clear
            root.showPanel()
        }
    }

    TaskCenterPanel {
        id: panel
        visible: false
        viewModel: root.viewModel
    }
}
