import QtQuick
import QtQuick.Layouts
import FusionUI
import VECreator
import PopupWndMgr

import GeneralBiz
Window {
    id: root
    color: LVColor.Clear
    flags: (vePlatform.isOSX() ? (Qt.FramelessWindowHint | Qt.Tool | Qt.WindowDoesNotAcceptFocus) : (Qt.FramelessWindowHint| Qt.Tool))
    //窗口的宽高由useGuideInner来设置
    width: useGuideInner.width
    height: useGuideInner.height

    property int guideWidth 
    property int guideHeight
    property int guideZorder
    property int guideOffset

    property string text
    property string direction
    property bool   hasVideo : false
    property string btnText: i18n.tr("web_i_know")
    property int    deltaX: 0
    property int    deltaY: 0
    property int    objHOffset: 0
    property int    objVOffset: 0
    property int    deltaXOffset: 0
    property int    deltaYOffset: 0
    property bool   objHCenter: false
    property bool   objVCenter: false
    property bool   startTimerEnabled: true
    property bool   enablePannelClose: false
    property bool   enableAutoClose: false  // true则在倒计时autoCloseMse毫秒后关闭，需同时设置startTimerEnabled为true
    property int    autoCloseMsec: 3000
    property bool   autoplay: true
    property bool   enableCancelBtn: false
    property bool   enableCloseBtn: true
    property string cancelBtnStr: i18n.tr("pc_link_ytb_tips_cancel")
    property int    preferredVideoHeight: 106
    property int    playerContentHeight: 106  // player content的高度
    property Component content: Item{}
    property bool   onlyCloseOnClose: false
    property int guideMode : 0 
    property int btnExtraBottomMargin: 0

    signal notifyViewed()
    signal closeBtnClicked()
    signal cancelBtnClicked()

    //新手引导
    UseGuideItem {
        id: useGuideInner
        btnExtraBottomMargin: root.btnExtraBottomMargin
        anchors.horizontalCenter: parent.horizontalCenter
        anchors.top: parent.top
        width: root.width 
        text: root.text
        btnText: root.btnText
        direction: root.direction
        objHCenter: root.objHCenter
        hasVideo: root.hasVideo
        objHOffset: root.objHOffset
        deltaXOffset: root.deltaXOffset
        deltaYOffset: root.deltaYOffset
        contentHeight: root.playerContentHeight
        autoplay: root.autoplay
        content: root.content
        enableCancelBtn: root.enableCancelBtn
        enableCloseBtn: root.enableCloseBtn
        cancelBtnStr: root.cancelBtnStr
        enableAutoClose: root.enableAutoClose
        autoCloseMsec: root.autoCloseMsec
        onlyCloseOnClose: root.onlyCloseOnClose
        guideMode: root.guideMode

        onNotifyViewed:{
            console.debug("onNotifyViewed")
            root.notifyViewed()
        }

        onCloseBtnClicked: {
            console.debug("onCloseBtnClicked")
            root.closeBtnClicked()
        }

        onCancelBtnClicked: {
            root.cancelBtnClicked()
        }
    }
    
}
