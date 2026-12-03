Wimport QtQuick
import QtQuick.Controls
import QtQuick.Window
import GeneralBiz
import Qt5Compat.GraphicalEffects
import FusionUI

import GeneralBizUI
import VECreator
import VipBiz

Item {
    id: root
    // 是否开启mouseArea点击事件
    property bool enableClick: false
    property int trialCount: 0
    property int oneoffCount: 0
    property string trialTextString
    property int sceneType: VipFeatureIconType.UseScene_normal
    property int iconSizeType: VipFeatureIconType.IconSizeType_middle
    property bool isButtonType: root.sceneType == VipFeatureIconType.UseScene_button
    property bool isEntryType: root.sceneType == VipFeatureIconType.UseScene_entry
    property bool enabled: true
    width: (trialBackground.active && trialBackground.item) ? trialBackground.item.width : 0
    height: (trialBackground.active && trialBackground.item) ? trialBackground.item.height : 0
    property int textScrollThreshold: 64 // 单个icon时需要滚动的背景的最大宽度，方便外部设置，转换到文本的配置需要减去边界的宽度
    property bool textAutoScroll: true
    property int radius: root.iconSizeType === VipFeatureIconType.IconSizeType_small ? 3 : 4
    function click() {
    }
    
    Component {
        id: trialBackgroundCom
        Rectangle {
            property string textColor: "#000000"
            anchors.fill: parent
            color: "#00C1CD"
            radius: root.radius
        }
    }


    Component {
        id: buttonTrialBackgroundCom
        Rectangle {
            id: creditsTrial
            property string textColor: LVColor.Text_Primary
            anchors.fill: parent
            radius: root.radius
            border {
                width: 0.5
                color: LVColor.Alpha20W
            }
            color: "#262626"
        }
    }
    
    Loader {
        id: trialBackground
        width: trialText.width + 6
        height: root.iconSizeType === VipFeatureIconType.IconSizeType_small ? 10 : 12
        active: AppPerformanceGlobalConfig.hideItemUiOptimizeEnable ? root.visible : true
        sourceComponent: (isButtonType || oneoffCount > 0) ? buttonTrialBackgroundCom :  trialBackgroundCom
    }

    VEScrollText {
        id: trialText
        maxWidth: root.textScrollThreshold - 6
        anchors.centerIn: parent
        height: trialBackground.height
        textComponet.color: trialBackground.item.textColor
        textComponet.font: root.iconSizeType === VipFeatureIconType.IconSizeType_small ? LVFont.SubtitleSemibold8 : LVFont.SubtitleSemibold9
        autoScroll: root.textAutoScroll
        text: {
            if (root.isEntryType)
                return i18n.tr("pc_free")
            if (oneoffCount > 0) {
                var left_count = oneoffCount + trialCount
                return i18n.ntr("pc_ai_characters_icon", "pc_ai_characters_icon", left_count).arg(left_count)
            }
            if (trialCount > 0)
                return root.trialTextString
            return ""
        }
    }

   Rectangle {
       id: mask
       anchors.fill: parent
       color: LVColor.Black00
       opacity: 0.5
       visible: !root.enabled
       layer.enabled: AppPerformanceGlobalConfig.hideItemUiOptimizeEnable ? (root.visible && mask.visible) : true
       layer.effect: OpacityMask {
           maskSource: trialBackground.item
       }
   }
   
    MouseArea {
        anchors.fill: parent
        enabled: enableClick
        cursorShape: Qt.PointingHandCursor
        onClicked: {
            root.click()
        }
    }
}
