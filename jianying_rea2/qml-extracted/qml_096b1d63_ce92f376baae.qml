Mimport QtQml
import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import GeneralBiz
import HomeScene

import FusionUI
import VECreator
import Campaign
Item {
    id: root
    width: 286
    height: 130
    property HomePageCampaignViewModel viewModel: null
    //property string strImage: ""
    property string strTitle: ""
    property string strStartTime: ""
    property string strEndTime: ""
    property bool hasTag: false
    property string tagColor: ""
    property string tagText: ""
    property int index: 0

    EMRoundedImage {
        id: campaignImage
        anchors.left: parent.left
        anchors.top: parent.top
        anchors.topMargin: 12
        width: 286
        height: 67
        color: LVColor.Black0B
        radius: 8
        z: 100

        contentImage: Image {
            id: image
            source: viewModel ? viewModel.listInfos[index].strImageUrl : undefined
            sourceSize: AppPerformanceGlobalConfig.qmlImageSourceSizeEnable
                        ? AppPerformanceGlobalConfig.imageSourceSizeForItem(this, source, 286, 67)
                        : undefined
            asynchronous: true
            smooth: true
        }

        MouseArea {
            id: imageMouseArea
            anchors.fill: parent
            cursorShape: Qt.PointingHandCursor
            onClicked: {
                viewModel.onClickToturial(index,false)
            }
        }
    }

    Text {
        id: campaignTitle
        visible: true
        clip: true
        elide: Text.ElideRight
        height: implicitHeight
        width: {
            //活动标题限定字符个数
            if (width > 229)
                 return 229
        }
        font: LVFont.SubtitleSemibold12
        color: LVColor.Grey2
        text: strTitle
        horizontalAlignment: Text.AlignLeft
        verticalAlignment: Text.AlignVCenter
        anchors {
            top: campaignImage.bottom
            topMargin: 8
            left: campaignImage.left
            leftMargin: 8
        }
        MouseArea {
            id: tipsShow
            hoverEnabled: true
            anchors.fill: parent
            cursorShape: Qt.PointingHandCursor
            onClicked: {
                viewModel.onClickToturial(index,false)
            }
        }
    }

    Text {
        id: timeRangeText
        font: LVFont.SubtitleRegular12
        color: LVColor.Text_Tertiary
        text: strStartTime != "" && strEndTime!="" ? strStartTime + i18n.tr("_to_") + strEndTime : ""
        anchors {
            top: campaignTitle.bottom
            topMargin: 4
            left: campaignTitle.left
        }
    }

    Rectangle {
        id: tagIcon
        visible: hasTag
        width: tagName.width + 12
        height: 16
        radius: 33
        color: tagColor
        opacity: 1
        anchors {
            left: campaignTitle.right
            leftMargin: 10
            verticalCenter: campaignTitle.verticalCenter
        }

        Text {
            id: tagName
            text: tagText
            font: LVFont.OverlineRegular10
            color: "white"
            anchors {
                horizontalCenter: parent.horizontalCenter
                verticalCenter: parent.verticalCenter
            }
        }
    }
}
