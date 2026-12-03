Aimport QtQml.Models
import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import Qt5Compat.GraphicalEffects
import GeneralBiz
import FusionUI
import FunctionPanel

import VECreator
import PopupWndMgr
UseGuideNew {
    id: keyFrameGuideItem
    bubbleType: PopupWinMgrDefine.UserBubbleClickToAddKeyframes
    scene: PopupWinMgrDefine.kEditorScene
    needWindow: false
    text: i18n.tr("click_to_add_keyframes")
    //btnText: i18n.tr("pc_understood")
    direction: "left"
    visible: true
    hasVideo: false
    deltaYOffset: 16
    objHOffset: 0
    objHCenter: false
    width: 176 + 12
    autoplay: false
    z: 320
    guideLoaderActive: {
        console.log("UserBubbleClickToAddKeyframes", QmlKeyframe.isKeyFrameGuideItemShow, PopupWindowMgr.EnableShowUseBubble(PopupWinMgrDefine.UserBubbleClickToAddKeyframes))
        return QmlKeyframe.isKeyFrameGuideItemShow && PopupWindowMgr.EnableShowUseBubble(PopupWinMgrDefine.UserBubbleClickToAddKeyframes)
    }
    guideLoaderVisible: guideLoaderActive
    Component.onCompleted:{
        console.debug("groupCreatedGuideItemLoader width", width, height)
    }

    onHeightChanged: {
        console.debug("groupCreatedGuideItemLoader height", width, height)
    }

    onNotifyViewed:{
        QmlKeyframe.isKeyFrameGuideItemShow = false;
        QmlKeyframe.clickKeyframeGuideButtonEx();
    }

    onCloseBtnClicked:{
        
    }

    function closeWindow() {
        if (keyFrameGuideItem.visible) {
            keyFrameGuideItem.closeUseGuidePanel()
        }
    }
    
}