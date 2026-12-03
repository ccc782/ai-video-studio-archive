iimport QtQuick
import GeneralBiz
import MaterialPanel

import VECreator

import FusionUI
import GeneralBizUI
Item {
    id: root
    property PersonalAdjustPresetPanelViewModel baseViewModel: null
    property alias needShowSectionHeader: presetPanel.needShowSectionHeader

    // Collection view
    LVCommonCollectionPanel {
        id: presetPanel
        
        anchors {
            top: parent.top
            left: parent.left
            right: parent.right
            bottom: parent.bottom
            topMargin: 4
        }

        panelControl: baseViewModel.getCollectionControl()
        needShowSectionHeader: false
        itemWidth: 86
        itemHeight: 86
        preLinkText: i18n.tr("pc_materiallib_mine_presets_none")
        defaultNoDataIconPath : "qrc:/MaterialPanel/resource/Base/presets_empty_icon.svg"
    }
}