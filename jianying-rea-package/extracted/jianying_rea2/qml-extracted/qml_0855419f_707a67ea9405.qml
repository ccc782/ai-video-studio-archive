import QtQuick
import QtQuick.Controls
import Qt5Compat.GraphicalEffects
import GeneralBiz
import FusionUI
import Purchase
import VECreator
import MaterialPanel
import FunctionPanel
import GeneralBizUI

LVCollectionItemView {
    id: root
    Accessible.name: "EffectItemView:" + (baseViewModel != null ? baseViewModel.name : "")
    Text {
        Accessible.description: "EffectItemView:"
                                + (baseViewModel != null ? baseViewModel.name : "")
    }
    
    //view持有viewmodel
    property AnimationEffectItemViewModel baseViewModel: AnimationEffectItemViewModel{}
    property bool isOpenContentBG: true
    property var  contentBGColor: LVColor.Fill_Background_Level5 //"#242424" //LVColor.Black2
    property bool importBtnVisible: baseViewModel.importBtnVisible
    property bool favbtnVisible: true
    property bool useStaticCover: false
    property bool enableTitleThumb: baseViewModel.enableTitleThumb
    property bool downloadable: true
    property bool selectBorderVisible: true
    property bool ignoreMouseExitedHover: false
    property bool isElideRight: false
    property color borderColor: LVColor.Brand_Primary_Default

    width: 86
    height: 86
    color: LVColor.Clear
    highlightColor: LVColor.Clear

    Loader {
        anchors.fill: parent
        source: {
            if (baseViewModel.isNullAnimation) {
                return "qrc:/FunctionPanel/text/Edit/materialCollectEmptyItemView.qml"
            } else {
                return "qrc:/FunctionPanel/video/animation/VideoAnimationInfoView.qml"
            }
        }
        onLoaded: {
            item.baseViewModel = Qt.binding(function() {
                return root.baseViewModel.viewModel;
            });
        }
    }
}
