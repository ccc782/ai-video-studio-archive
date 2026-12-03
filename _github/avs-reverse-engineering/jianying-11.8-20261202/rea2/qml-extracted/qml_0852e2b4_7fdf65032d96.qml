Timport QtQuick
import QtQuick.Controls
import GeneralBiz
import FusionUI
import MaterialPanel

import VECreator

Item {
    id: root
    property BaseBrandPresetPanelViewModel baseViewModel: BaseBrandPresetPanelViewModel {
        brandTypeName: "music"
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
        title: i18n.tr("brand_editor_audio")
        category: "sound"
        brandType: "music"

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
        preLinkText: i18n.tr("current_brand_resource_empty")
        defaultNoDataIconPath: "qrc:/MaterialPanel/resource/Base/brand_empty_icon.svg"

        itemWidth: CAPCUT ? Math.max(root.width - 24, 188) : 188
        itemHeight: CAPCUT ? 48 : 86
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
