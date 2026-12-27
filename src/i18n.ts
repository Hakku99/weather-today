import { getName } from 'i18n-iso-countries'
import type { Location } from './types/weather'

export type Language = 'en' | 'zh'

// English text is the key, so English needs no table and a missing translation still reads well.
export const zh: Record<string, string> = {
  "Today's Weather": '今日天气',
  'Weather search': '天气搜索',
  'City, Country': '城市, 国家',
  'Enter a city, e.g. Johor, MY': '输入城市，例如 新山, 马来西亚',
  'Search': '搜索',
  'Searching...': '搜索中...',
  'Reset': '重置',
  'Use my location': '使用我的位置',
  'Finding your location...': '正在定位...',
  'Finding your location... Use Reset to cancel.': '正在定位... 点「重置」可取消。',
  'Location access is blocked. Allow it in your browser, or search for a city.': '定位权限被关闭。请在浏览器中允许，或直接搜索城市。',
  'Your location could not be found. Search for a city instead.': '找不到你的位置，请直接搜索城市。',
  'Favorites': '收藏',
  'Favorite': '收藏',
  'Favorite {place}': '收藏 {place}',
  'Add {place} to favorites': '把 {place} 加入收藏',
  'Remove {place} from favorites': '取消收藏 {place}',
  'Show weather for {place}': '查看 {place} 的天气',
  'Favorites could not be saved. They will last for this session only.': '无法保存收藏，仅本次有效。',
  'Toggle dark mode': '切换深色模式',
  'Weather sounds': '天气音效',
  'Turn weather sounds on': '打开天气音效',
  'Turn weather sounds off': '关闭天气音效',
  'Switch to dark theme': '切换到深色界面',
  'Switch to light theme': '切换到浅色界面',

  // Studio
  'Weather studio with a presenter. The windows show the weather.': '天气演播室和主播，窗外是当地的天气。',
  'Say hello to the presenter': '和主播打个招呼',
  'Search a city': '搜索一个城市',
  'Tuning in...': '正在调频...',
  'No signal': '无信号',
  'Current weather': '当前天气',
  'Observation time unavailable': '观测时间不可用',
  'High': '最高',
  'Low': '最低',
  'Feels like': '体感',
  'Humidity': '湿度',
  'Wind': '风速',
  'Rain chance': '降水概率',
  'Sunrise': '日出',
  'Sunset': '日落',
  'N/A': '无数据',
  'Forecast': '天气预报',
  'Today': '今天',
  'Hourly': '每小时',
  'Back': '返回',
  'Hourly forecast': '每小时预报',
  'Next day': '下一天',
  'Choose a location': '选择地点',
  'Weather data ©': '天气数据 ©',
  'Buy me a coffee': '请我喝咖啡',
  'Privacy': '隐私说明',
  'Close': '关闭',
  'Searches go through our server, hosted on Vercel, to OpenWeather. The coordinates of the place you view also go to Open-Meteo.': '搜索内容会经由我们部署在 Vercel 上的服务器发给 OpenWeather。所查看地点的坐标也会发给 Open-Meteo。',
  'Your location is used only when you press "Use my location". It is rounded to about one kilometre and sent to OpenWeather to find your city. If your device cannot provide it, the approximate location of your IP address is used instead.': '只有点击「使用我的位置」时才会使用你的位置。坐标会先模糊到约一公里，再发给 OpenWeather 查找所在城市。如果设备无法定位，则改用 IP 地址的大致位置。',
  'Search history, favorites and settings are stored only in this browser. This site has no accounts, ads or tracking.': '搜索记录、收藏和设置只保存在这个浏览器中。本站没有账号、广告或跟踪。',

  // What the presenter says
  'Welcome! Which city shall we look at?': '欢迎收看！想看哪个城市的天气？',
  'One moment, finding the channel.': '请稍等，正在调到这个频道。',
  'Several places share that name. Which one?': '有几个同名的地方，要看哪一个？',
  'Hmm, I could not get a picture.': '咦，收不到画面呢。',
  'Thunder is around. Stay indoors if you can.': '有雷雨，尽量待在室内哦。',
  'Snow is falling. Dress warmly and watch your step.': '下雪了，穿暖一点，小心路滑。',
  'It is very hot. Drink plenty of water.': '天气很热，记得多喝水。',
  'It is cold outside. Wear a warm coat.': '外面很冷，穿件厚外套吧。',
  'Rain is expected. Take an umbrella.': '会下雨，记得带伞。',
  'Visibility is low. Take care on the road.': '能见度低，路上小心。',
  'Clear skies. A good day to go outside.': '天气晴朗，适合出门走走。',
  'Cloudy but calm. A light jacket is enough.': '多云但平静，带件薄外套就好。',

  // Weather categories, as named by OpenWeather
  'Clear': '晴', 'Clouds': '多云', 'Rain': '雨', 'Drizzle': '毛毛雨', 'Thunderstorm': '雷雨', 'Snow': '雪',
  'Mist': '薄雾', 'Fog': '雾', 'Haze': '霾', 'Smoke': '烟雾', 'Dust': '浮尘', 'Sand': '沙尘', 'Ash': '火山灰',
  'Squall': '狂风', 'Tornado': '龙卷风',

  // History
  'Search History': '搜索记录',
  'No searches yet': '还没有搜索记录',
  'Search again for {place}': '重新搜索 {place}',
  'Delete record for {place}': '删除 {place} 的记录',

  // Progress and results
  'Finding locations... Use Reset to cancel.': '正在查找地点... 点「重置」可取消。',
  'Fetching weather for {place}... Use Reset to cancel.': '正在获取 {place} 的天气... 点「重置」可取消。',
  'Weather loaded for {place}.': '已载入 {place} 的天气。',
  'Some weather details are unavailable.': '部分天气数据暂时没有。',
  'Choose a location. Select a matching city and country below.': '请在屏幕上选择对应的城市和国家。',

  // Problems
  'Enter a city, for example Johor or Johor, MY.': '请输入城市，例如 新山 或 新山, MY。',
  'Enter a country after the comma, or remove the comma to search by city only.': '请在逗号后输入国家，或去掉逗号只按城市搜索。',
  'That country name is ambiguous. Use a two-letter code: {codes}.': '这个国家名对应多个国家，请改用两位代码：{codes}。',
  'Enter a recognized English country name or two-letter code, such as Malaysia or MY. Do not include a state.': '无法识别这个国家。请输入国家名或两位代码，例如 马来西亚 或 MY，不要包含州或省。',
  'No weather was found for that location. Try another city or country.': '找不到该地点的天气，请换一个城市或国家。',
  'OpenWeather request limit reached. Please wait before trying again.': 'OpenWeather 请求次数已达上限，请稍后再试。',
  'OpenWeather is temporarily unavailable. Please try again later.': 'OpenWeather 暂时无法使用，请稍后再试。',
  'OpenWeather could not process this search. Check the location and try again.': 'OpenWeather 无法处理这次搜索，请检查地点后重试。',
  'OpenWeather returned invalid data. Please try again.': 'OpenWeather 返回了无效数据，请重试。',
  'No matching location found. Check the city and country and try again.': '找不到匹配的地点，请检查城市和国家后重试。',
  'No matching location found in the requested country. Check the city and country.': '在这个国家找不到该城市，请检查城市和国家。',
  'The weather request timed out. Please try again.': '请求超时，请重试。',
  'Unable to connect to OpenWeather. Check your connection and try again.': '无法连接 OpenWeather，请检查网络后重试。',
  'Unable to complete the search. Please try again.': '搜索未能完成，请重试。',
  'History storage is unavailable. Changes are kept only for this session and may be lost on refresh.': '无法保存搜索记录。更改只在本次有效，刷新后可能丢失。',
  'Saving history changes. Keep this page open until saving finishes.': '正在保存搜索记录，完成前请不要关闭页面。',
  'Some saved history could not be restored. Weather search is still available.': '部分搜索记录无法恢复，仍可正常搜索天气。',
  'Theme preference could not be saved. It will apply for this session only.': '无法保存主题设置，仅本次有效。',
  'Sound preference could not be saved. It will apply for this session only.': '无法保存音效设置，仅本次有效。',
}

export type Translate = (phrase: string, values?: Record<string, string>) => string

export const translator = (language: Language): Translate => (phrase, values = {}) =>
  (language === 'zh' ? zh[phrase] ?? phrase : phrase).replace(/\{(\w+)\}/g, (hole, name: string) => values[name] ?? hole)

export function placeName(location: Location, language: Language): string {
  if (language === 'en') return `${location.city}, ${location.countryCode}`
  return `${location.cityZh ?? location.city}, ${getName(location.countryCode, 'zh') ?? location.countryCode}`
}
