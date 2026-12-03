/import QtQml
import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import GeneralBiz
import FusionUI
import HomeScene

import VECreator
import GeneralBizUI

Item {
    id: root
    width: 62
    height: 60

    property JiMengAssetBrowserViewModel viewModel: null
    property CategoryItemModel dataViewModel: null
    property bool selected: false

    Component.onCompleted: {
        dataViewModel?.requestCover()
    }

    EMRoundedImage {
        id: boxItem
        width: 60
        height: 60
        anchors.top: parent.top
        anchors.left: parent.left
        color:LVColor.Clear
        CCImage {
            id: boxImage
            source: dataViewModel.cover
            smooth: true
            anchors.fill: parent
            opacity:selected ? 1:0.5
        }

        Rectangle{
            visible: selected
            radius: boxItem.radius
            color: LVColor.Clear
            border.width: 2
            border.color: "#00C1CD"
            anchors.fill: parent
        }
        
        MouseArea {
            id: imageMouseArea
            anchors.fill: parent
            hoverEnabled: true
            onClicked: {
                viewModel?.startPreview(dataViewModel?.entryId);
            }
        }
    }
}



