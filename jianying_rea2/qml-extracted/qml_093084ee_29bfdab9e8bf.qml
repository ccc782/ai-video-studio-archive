Oimport QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import GeneralBiz
import FusionUI
import HomeScene

import VECreator
import WebReview

Item {
    id: root
    width: 77.7
    height: 98
    
    property BrandKitPlaceHolderItemViewModel itemViewModel: null
    property BrandKitViewModel brandKitViewModel: null
    property bool hasUploadPermission: brandKitViewModel?.hasManagePermission ?? false
    property bool isLimit: itemViewModel ? itemViewModel.isLimit : false
    
    Connections {
        target: itemViewModel
        
        function onSigOpenFunctionDialog(source) {
            if (source == "default") {
                functionDialogLoader.showPopup()
            }
        }
    }

    Rectangle {
        id: content
        width: 77.7
        height: 80
        radius: 8
        color: mouseArea.containsMouse && !isLimit ? LVColor.White0A : LVColor.Alpha4W

        Image {
            id: cover
            source: itemViewModel ? itemViewModel.coverPath : ""
            width: 36
            height: 36
            sourceSize: Qt.size(width, height)
            smooth: false
            asynchronous: true
            anchors.verticalCenter: content.verticalCenter
            anchors.horizontalCenter: content.horizontalCenter
            visible: !hoverText.visible
        }
        
        Text {
            id: hoverText
            visible: mouseArea.containsMouse && isLimit
            width: 60
            anchors.verticalCenter: content.verticalCenter
            anchors.horizontalCenter: content.horizontalCenter
            text: i18n.tr("supports_uploading_most_percent_one_two").arg(itemViewModel.limitCount).arg(itemViewModel.typeName)
            font: LVFont.OverlineRegular10
            color: LVColor.Text_Primary
            wrapMode: Text.WordWrap
            horizontalAlignment: Text.AlignHCenter
        }
        
        MouseArea {
            id: mouseArea
            anchors.fill: parent
            hoverEnabled: true
            onClicked: {
                if (hasUploadPermission) {
                    itemViewModel.click("default")
                } else if (!hasUploadPermission) {
                    // 成员角色点击上传时弹出提示弹窗
                    itemViewModel.showMemberAlertWindow()
                }
            }
        }
    }
    
    Loader {
        id: functionDialogLoader
        
        visible: status == Loader.Ready
        
        function showPopup() {
            if (item == null) {
                if (itemViewModel?.modelType === BrandKitBaseItemViewModel.KPalette) {
                    sourceComponent = paletteComponent
                }
            }

            if (item) {
                item.open()
            }
        }
        
    }

    Component {
        id: paletteComponent
        BrandColorUploadPopup {
            id: palettePopup
            y: -8 - implicitHeight

            itemViewModel: root.itemViewModel
            brandKitViewModel: root.brandKitViewModel
        }
    }
}
