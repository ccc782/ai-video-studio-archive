	import QtQml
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
    Accessible.name: "HomePageMediaFileBrowseMaterial"
    Text {
        Accessible.description: "HomePageMediaFileBrowseMaterial"
    }

    width: 62
    height: 60
    property bool isBrandResource: false
    property ICategoryViewNotify rootListModel: null
    property CategoryItemModel dataViewModel: null

    property string materialId: isBrandResource ? dataViewModel.resourceId : dataViewModel.entryId
    property string coverImageUrl: isBrandResource ? dataViewModel.coverPath : dataViewModel.cover
    property string default_coverImageUrl: "default"
    property string fileName: isBrandResource ? dataViewModel.name : dataViewModel.entryName
    property int materialType: isBrandResource ? dataViewModel.modelType : dataViewModel.entryType
    property bool selected: false

    onCoverImageUrlChanged: {
        if(coverImageUrl != default_coverImageUrl){
            default_coverImageUrl = coverImageUrl
            //setImageUrl("")
        }
    }

    Component.onCompleted: {
        if(null != dataViewModel && coverImageUrl === "") {
            dataViewModel.requestCover()
        }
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
            source: coverImageUrl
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
            Accessible.name: "HomePageMediaFileBrowse"
            anchors.fill: parent
            hoverEnabled: true
            onClicked: {
                if(rootListModel){
                    rootListModel.showPreview("browse", materialId);
                }
            }
        }
    }
}



