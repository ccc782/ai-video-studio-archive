Iimport QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import QtQuick.Window
import GeneralBiz
import FusionUI

import HomeScene
import VECreator
import GeneralBizUI
import Qt5Compat.GraphicalEffects
import MaterialPanel
import VipBiz

Item {
    id: root
    width: textTip.implicitWidth + rightWrapper.visible * (4 + rightWrapper.width)
    height: textTip.implicitHeight

    property alias textContent: textTip.text
    property alias rightWrapperVisible: rightWrapper.visible
    property alias textTip: textTip

    Text {
        id: textTip
        font: LVFont.ButtonSemibold11
        color: LVColor.Text_Primary
        verticalAlignment: Text.AlignVCenter
    }

    VipFeatureIcon {
        id: rightWrapper
        anchors {
            left: textTip.right
            leftMargin: 4
            verticalCenter: textTip.verticalCenter
        }
        vipIdentifier: vip.UploadViaQRCode  
        sceneType: VipFeatureIconType.UseScene_normal
        iconSizeType: VipFeatureIconType.IconSizeType_middle
        visible: false
    }
}