mimport QtQuick
import GeneralBiz
import FusionUI
import MaterialPanel
import VECreator

Rectangle {
    id: root
    
    property bool isLoading: false
    property bool isLoadFailed: false
    property string tips: i18n.tr("pc_material_scroll_previous")
    
    color: LVColor.Clear
    
    signal retry()
    
    Text {
        id: tipsText
        visible: !isLoadFailed
        anchors {
            top: parent.top
            topMargin: 16
            horizontalCenter: parent.horizontalCenter
        }
        width: implicitWidth
        height: 14
        text: root.tips
        font: LVFont.ButtonSemibold11
        color: LVColor.Grey1A
        horizontalAlignment: Text.AlignHCenter
        enabled: false
    }
    
    Text {
        id: loadFailedText
        visible: isLoadFailed
        anchors {
            top: parent.top
            topMargin: 4
            horizontalCenter: parent.horizontalCenter
        }
        width: implicitWidth
        text: "<p>%1<a style='color:%2' href=\"retry\">%3</a></p>".arg(i18n.tr("loading_unsuccessful_n")).arg(LVColor.Brand_Primary_Default).arg(i18n.tr(LVSystemInfo.isMobile ? "click_to_try_again_pad" : "click_to_try_again"))
        textFormat: Text.RichText
        color: LVColor.Text_Primary
        font: LVFont.SubtitleRegular12
        wrapMode: Text.Wrap
        
        onLinkActivated: {
            retry()
        }
    }
        
    AnimatedImage {
        id: loadingImage
        visible: root.isLoading && !isLoadFailed
        anchors {
            bottom: parent.bottom
            bottomMargin: 16
            horizontalCenter: parent.horizontalCenter
        }
        width: 30
        height: 23
        playing: loadingImage.visible
        asynchronous: true
        source: "qrc:/GeneralBizUI/resources/windows/loading_more.gif"
    }
}
