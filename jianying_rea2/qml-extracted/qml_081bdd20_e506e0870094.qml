	import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import QtQuick.Shapes
import Qt5Compat.GraphicalEffects
import GeneralBiz
import FeedFlow
import FusionUI
import Player

import VECreator
import PersonalPage
import GeneralBizUI
// 使用模板按钮
LVButton {
    id: useBtnRoot

    // 注意这里传入的 btnViewModel 的类型可能是
    // FeedItemDetailViewModel 或者 OnlineDraftTemplateInfoViewModel
    property var btnViewModel: null
    property string unlockButtonBadge: btnViewModel ? btnViewModel.unlockButtonBadge : ""
    signal beforeClicked()
    text: btnViewModel.isCommerceTemplate ? btnViewModel.useTemplateText : i18n.tr("use_template_pc") 

    // TemplateComponents.VipButtonBadge {
    //     visible: btnViewModel.isCommerceTemplate || btnViewModel.isPersonalTemplate || btnViewModel.isGroupTemplate
    //     text: useBtnRoot.unlockButtonBadge
    // }

    onClicked: {
        useBtnRoot.beforeClicked()
        if(btnViewModel){
            btnViewModel.useBtnClicked()
        }
    }
    onVisibleChanged: {
        if (btnViewModel && visible) {
            btnViewModel.trackUseBtnVisible();
        }
    }
    Component.onCompleted: {
        if (appContext.isEnterpriseEdition) {
            primary = true;
            isVip = false;
            isGroupVip = false;
        } else {
            primary = Qt.binding(function() {
                if (btnViewModel.isGroupTemplate) {
                    if (btnViewModel.unlockButtonBadge == i18n.tr("PC_collaboration_edition")) {
                        return false;
                    } else {
                        return true;
                    }
                }
                if (btnViewModel.isCommerceTemplate) return false;
                if (btnViewModel.isPersonalTemplate) return false;
                return true;
            })
            isVip = Qt.binding(function() {
                if (btnViewModel.isGroupTemplate) return true;
                if (btnViewModel.isCommerceTemplate) return true;
                if (btnViewModel.isPersonalTemplate) return true;
                return false;
            })
            isGroupVip = Qt.binding(function() {
                return false;
            })
        }
    }
}
