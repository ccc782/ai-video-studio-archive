gimport QtQuick
import QtQuick.Controls
import GeneralBiz
import FusionUI
import HomeScene

import VECreator
import GeneralBizUI

LVMenu {
    id: root
    width: implicitWidth > 137 ? implicitWidth : 137
    property bool openVisible: true

    signal openTriggered()
    signal downloadTriggered()
    signal newProjectTriggered()

    delegate: VEShortcutToolTipMenuItem {
        id: toolTipMenuItem
        menuSpacing: root.menuSpacing
        menuItemHeight: 32
        textFont: LVFont.ButtonSemibold11
        tooltipText: toolTipMenuItem.action ? (toolTipMenuItem.action.toolTips !== undefined ? toolTipMenuItem.action.toolTips : "") : ""
        forceShowToolTip: toolTipMenuItem.action ? (toolTipMenuItem.action.forceShowToolTip !== undefined ? toolTipMenuItem.action.forceShowToolTip : false) : false
        isVIP: toolTipMenuItem.action ? (toolTipMenuItem.action.isVIP !== undefined ? toolTipMenuItem.action.isVIP : false) : false
        isLimitFree: toolTipMenuItem.action ? (toolTipMenuItem.action.isLimitFree !== undefined ? toolTipMenuItem.action.isLimitFree : false) : false
    }

    Action {
        id: openAction
        text: openVisible ? i18n.tr("open") : "_hide_"
        onTriggered: {
            openTriggered()
        }
    }

    Action {
        id: downloadAction
        text: i18n.tr("download")
        onTriggered: {
            downloadTriggered()
        }
    }

    Action {
        id: newProjectAction
        text: i18n.tr("capcut_launchpad_new_draft_btn")
        onTriggered: {
            newProjectTriggered()
        }
    }
}



