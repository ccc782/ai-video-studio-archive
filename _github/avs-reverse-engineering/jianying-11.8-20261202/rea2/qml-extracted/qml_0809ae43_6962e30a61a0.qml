}import QtQml
import QtQuick
import QtQuick.Controls
import QtQuick.Window
import QtQuick.Layouts
import Qt5Compat.GraphicalEffects
import QtQuick.Shapes
import GeneralBiz
import FusionUI
import MaterialPanel

import VECreator
import PersonalPage
import FeedFlow
Item{
    id: root
    component FavBtn: QUIButton {
        id: favbtn
        property bool bFavorited: false
        property var favPicPath: bFavorited ? "qrc:/MaterialPanel/resource/Sound/faved.png" : "qrc:/MaterialPanel/resource/Sound/fav.png"

        signal favBtnClicked()

        width: 22
        height: 22
        iconWidth: width
        iconHeight: height
        defaultColor: LVColor.Clear
        activedMaskColor: LVColor.Clear
        hoverEnabled: false

        Rectangle {
            anchors.fill: parent
            radius: width / 2
            color: LVColor.Black4
        }

        Image {
            id: favPic
            source: favbtn.favPicPath
            fillMode: Image.Pad
            anchors.fill: parent
        }

        onClicked: {
            favbtn.favBtnClicked()
        }
    }

}


