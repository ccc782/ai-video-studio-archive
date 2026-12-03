
import QtQuick
import GeneralBiz

import MaterialPanel
import GeneralBizUI

import VECreator
import FusionUI

Item {
    id: root

    property string panelID: ""
    property alias itemWidth: collectionClipView.itemWidth
    property alias itemHeight: collectionClipView.itemHeight
    property alias itemColSpacing: collectionClipView.itemColSpacing
    property alias showHeaderWhenNoData: collectionClipView.showHeaderWhenNoData
    property VEEffectCollectionViewModel baseViewModel: null

    onBaseViewModelChanged: {
        if(baseViewModel) {
            baseViewModel.collectionView = collectionClipView.collectionView
            baseViewModel.panel = panelID
            baseViewModel.viewDidLoad()
        }
    }

    VECollectionView {
        id: collectionClipView
        baseViewModel: root.baseViewModel
        anchors.fill: parent
        topMargin: 16
        leftMargin: 11
        rightMargin: 11
        bottomMargin: 16
        color: LVColor.Clear
        contentTopMargin: 4
        contentBottomMargin: 16
        showHeaderWhenNoData: false
        itemColSpacing: 16
        itemRowSpacing: 12
        itemHeight: 109
        itemWidth: 86

        onVisibleChanged: {
            if (visible && baseViewModel) {
                baseViewModel.getTabData()
            }
        }
    }

    LoadTipPanel {
        id: loadingImage
        anchors.fill: parent
        rightBottomRadius: 8
        visible: baseViewModel.loadStatus === VEEffectCollectionViewModel.Loading || baseViewModel.loadStatus === VEEffectCollectionViewModel.LoadError
        isLoading: baseViewModel.loadStatus === VEEffectCollectionViewModel.Loading
        onSignalRetry: {
            baseViewModel.getTabData()
        }
    }
}
