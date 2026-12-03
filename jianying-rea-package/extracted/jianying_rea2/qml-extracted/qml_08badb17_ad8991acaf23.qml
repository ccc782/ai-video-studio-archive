import QtQuick
import QtQuick.Controls
import GeneralBiz
import FusionUI

import VECreator
import FunctionPanel
LVWindow {
    id: root
    width: 924
    height: 565
    minimumWidth : 924
    minimumHeight : 565
    modality: Qt.ApplicationModal
    resizable: !LVSystemInfo.isMac
    movable:  true
    showMaxBtn: !LVSystemInfo.isMac
    showMinBtn: false
    title: i18n.tr("pc_ai_effect_inspiration")
    closeOnCtrlW: false
    property var settingModel

    LVWindow.TitleBar {
        id: titleBar
    }

    InspirationPageView {
        id: pageView

        anchors {
            top:parent.top
            topMargin: 36
            left: parent.left
            leftMargin: 0
            right: parent.right
            bottom: parent.bottom
            bottomMargin: 20
        }

        settingModel: root.settingModel

        onSelectedChanged:(item, isHoverClick)=>{
            if(item){
                pageView.hideHoverWindow()
            }
        }
    }
}
