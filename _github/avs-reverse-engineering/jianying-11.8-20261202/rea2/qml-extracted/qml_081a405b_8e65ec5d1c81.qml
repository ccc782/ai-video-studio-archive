//
// Created by linyang.yl on 2023/10/29.
// 负责增量搜索loading item的展示
import QtQuick
import QtQuick.Controls
import GeneralBiz
import FusionUI
import GeneralBizUI

import VECreator
QUIShapeRectangle {
    id: root
    anchors.fill: parent
    property QtObject itemViewModel: null
    property bool error: itemViewModel?.error ?? false

    AnimatedImage {
        id: loadingImage
        width: 16
        height: 9
        visible: !error
        asynchronous: AbTestConfigSettings.enableAnimatedImageAsync
        anchors {
            centerIn: parent
        }
        playing: visible
        source: "qrc:/GeneralBizUI/resources/windows/loading_more.gif"
    }

    Item {
        id: retryRect
        anchors.left: parent.left
        anchors.verticalCenter: parent.verticalCenter
        anchors.leftMargin: 28
        visible: root.error
        width: loadErrorRow.width
        height: root.height
        Row {
            id: loadErrorRow
            height: parent.height
            anchors.left: parent.left
            anchors.verticalCenter: parent.verticalCenter
            spacing: 4
            Rectangle {
                id: loadBkRect
                anchors {
                    verticalCenter: parent.verticalCenter
                }
                width: 18
                height: 18
                radius: 9
                color: LVColor.State_Negative_Pressed
                Image {
                    id: loading_image
                    source: "qrc:/MaterialPanel/resource/Base/retry.svg"
                    width: 18
                    height: 18
                    anchors.centerIn: parent
                    sourceSize: Qt.size(width * 2, height * 2)
                }
            }

            Text {
                id: tip
                anchors {
                    verticalCenter: parent.verticalCenter
                }
                text: i18n.tr("pc_network_anomaly")
                color: LVColor.Text_Primary
                font: LVFont.OverlineRegular10
            }

            Text {
                id: retryBtn
                anchors {
                    verticalCenter: parent.verticalCenter
                }
                text: i18n.tr(LVSystemInfo.isMobile ? "click_to_try_again_pad" : "click_to_try_again")
                font: LVFont.OverlineRegular10
                color: LVColor.Brand_Primary_Default
                MouseArea {
                    anchors.fill: parent
                    cursorShape:Qt.PointingHandCursor
                    onClicked: {
                        itemViewModel?.retryBtnClicked()
                    }
                }
                visible: root.error
            }
        }
    }
}
