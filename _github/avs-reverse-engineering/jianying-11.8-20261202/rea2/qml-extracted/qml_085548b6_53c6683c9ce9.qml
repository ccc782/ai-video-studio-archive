Eimport QtQuick
import QtQuick.Controls
import QtQuick.Layouts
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
    property ToneEffectItemViewModel baseViewModel: ToneEffectItemViewModel{}
    property bool isOpenContentBG: true
    property var  contentBGColor: LVColor.Fill_Background_Level5 //"#242424" //LVColor.Black2
    property bool importBtnVisible: false
    property bool useStaticCover: false
    property bool downloadable: false
    property bool selectBorderVisible: true
    property bool ignoreMouseExitedHover: false
    property bool isElideRight: false
    property color borderColor: LVColor.Brand_Primary_Default
    
    property string duration: baseViewModel.duration
    width: 86
    height: 86
    color: LVColor.Clear
    highlightColor: LVColor.Clear

    Loader {
        anchors.fill: parent
        source: {
            if (baseViewModel.itemType == "tone") {
                return "qrc:/FunctionPanel/text/text_reading/TextReadingItemInfoNewView.qml"
            } else if (baseViewModel.itemType == "voice-change") {
                return "qrc:/FunctionPanel/audio/effect/soundChangePanel/VCItemNewView.qml"
            } else {
                return ""
            }
        }
        onLoaded: {
            item.baseViewModel = Qt.binding(function() {
                return root.baseViewModel.viewModel;
            });
        }
    }
}
