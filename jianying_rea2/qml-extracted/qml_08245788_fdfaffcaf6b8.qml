Aimport QtQuick
import QtQuick.Controls
import Qt5Compat.GraphicalEffects
import GeneralBiz
import FusionUI
import TimeLine
import FunctionPanel
import Player
import RoughCut

import VECreator
Rectangle{
    id: root
    anchors.fill: parent
    color: LVColor.Black1
    radius: 8
    property TextRoughEditorPlayerViewModel viewModel: TextRoughEditorPlayerViewModel {}

    Item{
        id: playerContainer
        anchors.left: parent.left
        anchors.right: parent.right
        anchors.top: parent.top
        anchors.bottom: parent.bottom
        anchors.leftMargin: 8
        anchors.rightMargin: 8
        anchors.topMargin: 8
        anchors.bottomMargin: 8
        Loader{
            id:videoEntity
            active: !viewModel.isPreviewAudio
            visible: active
            anchors.left: parent.left
            anchors.right: parent.right
            anchors.top: parent.top
            anchors.bottom: parent.bottom
            anchors.bottomMargin: 40
            sourceComponent:  PlayerWindow {
                activeCurrentScene: true
                playerViewModel: VEPlayerViewModelImp{}
            }
        }
        Component.onCompleted: {
            viewModel.init()
        }

        Image {
            id:bkPic
            visible: viewModel.isPreviewAudio
            width: 300
            height: 300
            source: "qrc:/Player/resource/Image/coverImage.png"
            anchors.centerIn: parent
            sourceSize: Qt.size(width, height)

            smooth: true
        }
    }
}
