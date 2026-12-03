)import QtQuick
import QtQuick.Controls
import GeneralBiz
import FusionUI
import MaterialPanel

import VECreator

Item {
    id: root
    property BaseBrandPresetPanelViewModel baseViewModel: BaseBrandPresetPanelViewModel {
        brandTypeName: "text_presets"
    }
    property bool isEmpty: false
    property int itemHeight: 104
    property int itemWidth: 86
    property string panelID: ""
    property bool mediaCapitalOpt: false
    property bool hasLoaded: false

    Connections {
        target: baseViewModel

        function onGroupIdChanged(groupId) {
            console.log("lzz groupId changed for uploading:",groupId);
            menuBar.switchGroup(groupId, false);
        }
    }


    BrandMaterialMenuBar {
        id: menuBar
        category: "text"
        brandType: "text_presets"
        title: CAPCUT ? i18n.tr("pc_preset") : i18n.tr("brand_presets")
        z: 9999

        onReloadData: function (groupId, isClear) {
            baseViewModel.reloadTabDataWithGroup(groupId,isClear);
        }

        anchors {
            left: parent.left
            leftMargin: 12
            right: parent.right
            rightMargin: 12
            top: parent.top
            topMargin: 12
        }
    }

    LVCommonCollectionPanel {
        id: brandMediaPanel
        panelControl: baseViewModel.getCollectionControl()
        anchors {
            left: parent.left
            right: parent.right
            bottom: parent.bottom
            top: menuBar.bottom
            topMargin: 4
        }
        needShowSectionHeader: false
        preLinkText: i18n.tr("pc_materiallib_no_results")
        defaultNoDataIconPath: "qrc:/MaterialPanel/resource/Base/media_common_empty_icon.svg"

        onCollectionDidLoad: {

        }
    }

    onVisibleChanged : {
        if (root.visible && !root.hasLoaded ) {
            root.hasLoaded = true;
            baseViewModel.reloadTabDataWithGroup(BrandKitManager.getBrandTeamId(menuBar.selectedIndex),false);
        }
    }

}
