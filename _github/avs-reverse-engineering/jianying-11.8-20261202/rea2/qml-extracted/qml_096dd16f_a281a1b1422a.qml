Himport QtQuick
import QtQuick.Controls
import QtQuick.Window
import Qt5Compat.GraphicalEffects
import FusionUI
import VipBiz

Rectangle {
    id: root
    width: textItem.width + 16
    height: 24
    radius: 6
    color: LVColor.Alpha5W
    visible: bannerViewModel.bannerText.length > 0
    property VipExportBannerViewModel bannerViewModel: VipExportBannerViewModel {
    }
    Text {
        id: textItem
        text: bannerViewModel.bannerText
        font: LVFont.ButtonSemibold11
        color: LVColor.White00
        anchors.centerIn: parent
    }
}
