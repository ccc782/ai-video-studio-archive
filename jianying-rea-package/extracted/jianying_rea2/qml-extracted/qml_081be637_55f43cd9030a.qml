pimport QtQuick
import QtQuick.Controls
import GeneralBiz
import FusionUI
import MaterialPanel

import VECreator
QUIShapeRectangle {
    id: root
    
    property var isFailed: false
    property var isLoading: false
    property var isDelayLoading: false
    property var showLoading: false
    
    signal signalRetry()
    
    visible: root.isFailed || (root.showLoading && root.isLoading)
    color: LVColor.Alpha60B
    anchors.fill: parent
    
    onIsLoadingChanged: {
        if (isDelayLoading) {
            showLoading = false
            if (isLoading) {
                loadingTimer.restart()
            }
            else {
                loadingTimer.stop()
            }
        }
        else {
            showLoading = isLoading
        }
    }
    
    Timer {
        id: loadingTimer
        interval: 2000
        repeat: false
        running: false
        triggeredOnStart: false
        onTriggered: {
            root.showLoading = true
        }
    }
    
    Item {
        visible: root.showLoading
        anchors.fill: parent
        
        AnimatedImage {
            id: loadingImage
            visible: true
            anchors {
                verticalCenter: parent.verticalCenter
                horizontalCenter: parent.horizontalCenter
            }
            width: 30
            height: 23
            playing: root.isLoading
            asynchronous: true
            source: "qrc:/GeneralBizUI/resources/windows/loading_more.gif"
        }
    }
    
    Rectangle{
        id:failContainer
        visible: root.isFailed
        color: LVColor.Alpha8W
        width: 140
        height: Math.max(48, textTip.contentHeight)
        anchors.centerIn: parent
        radius: 4
        
        Rectangle{
            id: failRect
            anchors{
                left: parent.left
                leftMargin: 16
                verticalCenter: parent.verticalCenter
            }
            width:18
            height:18
            radius: 9
            color: "#C30000"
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
            id: textTip
            text: i18n.tr("pc_loading_fail_comma") + " " + "<a style='text-decoration:none;color:#00c1cd' href=\"#\">" + i18n.tr("pc_click_for_retry") + "</a>"
            wrapMode: Text.Wrap
            color: LVColor.Text_Primary
            font: LVFont.OverlineRegular10
            linkColor: LVColor.Brand_Primary_Default
            textFormat: Text.RichText
            anchors {
                left: failRect.right
                leftMargin: 4
                right: parent.right
                rightMargin: 4
                verticalCenter: parent.verticalCenter
            }
            onLinkActivated: {
                root.signalRetry()
            }
        }
    
    }
}
