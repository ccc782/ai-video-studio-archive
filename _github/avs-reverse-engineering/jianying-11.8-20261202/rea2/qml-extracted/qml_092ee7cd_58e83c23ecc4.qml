pimport QtQuick
import QtQuick.Controls
import GeneralBiz
import FusionUI
import HomeScene

import VECreator
import GeneralBizUI

LVMenu {
    id: contextMenu
    width: 137

    property JiMengFilterSortProxy sortProxy: null
    property int entryType: JiMengAssetCategoryViewModel.KMaterial

    signal refreshPageTriggered()
    signal mainSortChanged()
    signal subSortChanged()
    signal filterTypeChanged()

    delegate: VEShortcutMenuItem {
        menuSpacing: CAPCUT ? 0 : contextMenu.menuSpacing
        menuItemHeight: 32
        textFont: LVFont.ButtonSemibold11
    }

    JiMengSortMenuPage {
        id: mediaSortSubMenu
        title: i18n.tr("pc_cloud_sort_by")
        uiFrom: JiMengFilterSortProxy.KFromRightContextMenu
        sortProxy: contextMenu.sortProxy
        onSigMainSortChanged: {
            mainSortChanged()
        }
        onSigSubSortChanged: {
            subSortChanged()
        }
    }

    JiMengFilterMenu {
        id: mediaFilterMenu
        title: i18n.tr("pc_cloud_filter_type")
        uiFrom: JiMengFilterSortProxy.KFromRightContextMenu
        sortProxy: contextMenu.sortProxy
        entryType: contextMenu.entryType
        onSigCloseMenu: {
            contextMenu.close()
        }
        onSigFilterTypeChanged: {
            filterTypeChanged()
        }
    }


    LVMenu.LVMenuSeparator {
        implicitHeight: visible ? menuSpacing + separatorLineHeight : 0
    }

    Action {
        id: refreshPage
        text: i18n.tr("pc_refresh")
        onTriggered: {
            refreshPageTriggered()
        }
    }
}
