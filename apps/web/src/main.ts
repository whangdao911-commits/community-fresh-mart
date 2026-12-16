import { createApp } from 'vue';
import { createPinia } from 'pinia';
import {
  Button,
  Cell,
  Checkbox,
  Dialog,
  Empty,
  Field,
  Form,
  Icon,
  Loading,
  NavBar,
  NoticeBar,
  Popup,
  Search,
  Skeleton,
  Step,
  Stepper,
  Steps,
  Swipe,
  SwipeItem,
  Switch,
  Tab,
  Tabs,
  Tag,
} from 'vant';

import 'vant/es/button/style';
import 'vant/es/cell/style';
import 'vant/es/checkbox/style';
import 'vant/es/dialog/style';
import 'vant/es/empty/style';
import 'vant/es/field/style';
import 'vant/es/form/style';
import 'vant/es/icon/style';
import 'vant/es/loading/style';
import 'vant/es/nav-bar/style';
import 'vant/es/notice-bar/style';
import 'vant/es/popup/style';
import 'vant/es/search/style';
import 'vant/es/skeleton/style';
import 'vant/es/step/style';
import 'vant/es/stepper/style';
import 'vant/es/steps/style';
import 'vant/es/swipe/style';
import 'vant/es/swipe-item/style';
import 'vant/es/switch/style';
import 'vant/es/tab/style';
import 'vant/es/tabs/style';
import 'vant/es/tag/style';
import 'vant/es/toast/style';

import './styles/theme.css';
import App from './App.vue';
import { router } from './router';

const app = createApp(App);
app.use(createPinia());
app.use(router);

for (const comp of [
  Button,
  Cell,
  Checkbox,
  Dialog,
  Empty,
  Field,
  Form,
  Icon,
  Loading,
  NavBar,
  NoticeBar,
  Popup,
  Search,
  Skeleton,
  Step,
  Stepper,
  Steps,
  Swipe,
  SwipeItem,
  Switch,
  Tab,
  Tabs,
  Tag,
]) {
  app.use(comp);
}

app.mount('#app');
