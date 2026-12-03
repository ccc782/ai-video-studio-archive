import QtQuick
import QtQuick.Controls
import Qt.labs.platform
import Qt5Compat.GraphicalEffects
import GeneralBiz
import FusionUI

import VECreator
import Feedback

LVWindow {
    id: root

    property int itemSpacing: 24
    property AppStoreRatingViewModel viewModel: AppStoreRatingViewModel{
    }

    width: 338
    height: 368
    modality: Qt.ApplicationModal
    showMinBtn: false
    title: i18n.tr("feedback")

    Component.onCompleted: {
        viewModel?.updateLastPopup()
    }

    LVWindow.TitleBar {
        id: titleBar
    }

    Image {
        id: topPicture
        width:290
        height: 100
        source: "qrc:/GeneralBiz/feedback/FeedbackResources/toppicture.png"
        fillMode: Image.PreserveAspectFit
        anchors.topMargin: itemSpacing
        anchors.top: titleBar.bottom
        anchors.horizontalCenter: parent.horizontalCenter
    }

    Rectangle {
        id: content
        width: parent.width - 2 * itemSpacing
        anchors.top: topPicture.bottom
        anchors.topMargin: itemSpacing
        anchors.horizontalCenter: parent.horizontalCenter
        Text {
            id: title
            color: LVColor.White00
            font: LVFont.H4Headline20
            height: 28
            text: i18n.tr("enjoying_cc")
            anchors.horizontalCenter: parent.horizontalCenter
        }
        Text {
            id: subTitle
            color: LVColor.Text_Secondary
            font: LVFont.SubtitleRegular12
            wrapMode: Text.WordWrap
            height: 16
            text: i18n.tr("appreciate_your_opinions")
            anchors.top: title.bottom
            anchors.topMargin: 6
            anchors.horizontalCenter: parent.horizontalCenter
        }
    }

    Rectangle {
        id: spliter
        width: parent.width
        height: 1
        color: LVColor.Line_Level2
        anchors.bottom: commitBtn.top
        anchors.bottomMargin: 16
    }

    QUIButton {
        id: commitBtn
        defaultColor: LVColor.Brand_Primary_Default
        height: 28
        width: 338 - 2 * itemSpacing
        radius: 4
        title: i18n.tr("rate_5_stars")
        anchors.bottom: feedbackBtn.top
        anchors.bottomMargin: 12
        anchors.horizontalCenter: parent.horizontalCenter

        onClicked: {
            viewModel?.gotoAppStoreRating();
        }
    }

    QUIButton {
        id: feedbackBtn
        defaultColor: LVColor.Indigo0
        height: 28
        width: 338 - 2 * itemSpacing
        radius: 4
        title: i18n.tr("give_feedback_pc")
        anchors.bottom: parent.bottom
        anchors.bottomMargin: itemSpacing
        anchors.horizontalCenter: parent.horizontalCenter

        onClicked: {
            viewModel?.showFeedBackDialog();
        }
    }

    onVisibleChanged: {
        let pWin = this.transientParent ? this.transientParent : (this.parent ? this.parent.Window.window : null);
        if (pWin && pWin !== null) {
            if (visible) {
                pWin.darken();
            } else {
                pWin.cancelDarken();
            }
        }
    }
    
    Connections {
        function onSignalCommit() {
            root.realClose()
        }
        
        target: viewModel
    }
}
